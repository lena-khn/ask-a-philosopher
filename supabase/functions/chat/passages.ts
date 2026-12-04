// Shared by every reply type: find a philosopher's own passages, and check quotations against them (rule 4).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export type Passage = { book_id: string; paragraph: number; section: string | null; content: string; title: string; translator: string | null };
export type ModelSource = { label?: string; kind?: string; quote?: string; passage_index?: number };
export type CheckedSource = { label: string; kind: string; text?: string; bookId?: string; paragraph?: number };

export const PASSAGE_CHARS = 700;

export async function searchPassages(admin: SupabaseClient, philosopherId: string, query: string, limit = 4): Promise<Passage[]> {
  const words = query.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  for (const q of [query, words.slice(0, 8).join(' or ')]) {
    if (!q.trim()) continue;
    const { data } = await admin.rpc('search_passages', { p_philosopher: philosopherId, p_query: q, p_limit: limit });
    if (data && data.length) return data as Passage[];
  }
  return [];
}

const ASK_WORDS = new Set('what does mean meaning explain tell about your this that with from think believe define teach could would please mind thing things idea ideas philosophy life people'.split(' '));

/** When they ask about an idea ("what is compensation?"), the chapter named after it comes first. */
export async function chapterAbout(admin: SupabaseClient, philosopherId: string, query: string, limit = 2): Promise<Passage[]> {
  const words = [...new Set(query.toLowerCase().match(/[a-z]{4,}/g) ?? [])].filter((w) => !ASK_WORDS.has(w)).slice(0, 4);
  if (!words.length) return [];
  const { data } = await admin
    .from('passages')
    .select('book_id, paragraph, section, content, books!inner(title, translator, philosopher_id)')
    .eq('books.philosopher_id', philosopherId === 'socrates' ? 'plato' : philosopherId)
    .or(words.map((w) => `section.ilike.%${w}%`).join(','))
    .textSearch('fts', words.join(' or '), { type: 'websearch', config: 'english' })
    .limit(20);
  type Row = { book_id: string; paragraph: number; section: string | null; content: string; books: { title: string; translator: string | null } };
  const has = (r: Row) => words.filter((w) => r.content.toLowerCase().includes(w.slice(0, 6))).length;
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.content.length > 150)
    .sort((a, b) => has(b) - has(a) || a.paragraph - b.paragraph)
    .slice(0, limit)
    .map((r) => ({ book_id: r.book_id, paragraph: r.paragraph, section: r.section, content: r.content, title: r.books.title, translator: r.books.translator }) as Passage);
}

export function passageBlock(passages: Passage[]): string {
  return passages.length
    ? passages
        .map((p, i) => `[${i}] ${p.title}${p.section ? `, ${p.section}` : ''}${p.translator ? ` (tr. ${p.translator})` : ''}:\n${p.content.slice(0, PASSAGE_CHARS)}`)
        .join('\n\n')
    : '(No matching passages were found in your texts for this question.)';
}

const norm = (t: string) => t.replace(/[“”"]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const KINDS = new Set(['quotation', 'teaching', 'interpretation', 'uncertain']);

/** A quotation must match a passage word for word, or it is downgraded to "teaching". */
export function checkSources(list: unknown, passages: Passage[], fallbackLabel: string, max = 3): CheckedSource[] {
  return (Array.isArray(list) ? (list as ModelSource[]) : [])
    .filter((s) => s && typeof s === 'object' && KINDS.has(String(s.kind)))
    .map((s) => {
      const idx = Number(s.passage_index);
      return { s, p: Number.isInteger(idx) && idx >= 0 ? passages[idx] : undefined };
    })
    // An "interpretation" or "uncertain" note that points at no passage and names no book adds nothing
    // (every reply is already marked as AI): don't show an empty source card.
    .filter(({ s, p }) => p || (/[a-z]/i.test(String(s.label ?? '')) && !/^\W*(ai )?(interpretation|uncertain|teaching|quotation|none|n\/a|source)s?\W*$/i.test(String(s.label))) || s.kind === 'teaching' || s.kind === 'quotation')
    .slice(0, max)
    .map(({ s, p }) => {
      const quote = String(s.quote ?? '');
      const exact = s.kind === 'quotation' && p && quote.length > 3 && norm(p.content).includes(norm(quote));
      const label = String(s.label ?? '').trim();
      const given = KINDS.has(label.toLowerCase()) ? '' : label;
      return {
        label: (given || (p ? `${p.title}${p.section ? `, ${p.section}` : ''}` : `${fallbackLabel}’s documented teaching`)).slice(0, 120),
        kind: s.kind === 'quotation' && !exact ? 'teaching' : String(s.kind),
        text: exact ? quote : undefined,
        bookId: p?.book_id,
        paragraph: p?.paragraph,
      };
    });
}

/** Read a JSON object out of a model reply, even if wrapped in prose or code fences. */
export function parseObject(text: string): Record<string, unknown> | null {
  const t = text.trim();
  for (const candidate of [t, t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)]) {
    try {
      const o = JSON.parse(candidate);
      if (o && typeof o === 'object' && !Array.isArray(o)) return o as Record<string, unknown>;
    } catch {
      /* try next */
    }
  }
  return null;
}

export const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const strList = (v: unknown, n: number, max = 160) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : []);

const COMMON = new Set('about after again against always another because before being between could every first great having might never nothing other people place right shall should since still their there these thing things think those though through under until where which while whole whose without would years yourself'.split(' '));
const telling = (t: string) => new Set((t.toLowerCase().match(/[a-z]{5,}/g) ?? []).filter((w) => !COMMON.has(w)));

/** A book is only shown when the reply really draws on it (not because the search found it). */
export function drawnOn(reply: string, passages: Passage[]) {
  const said = telling(reply);
  return (s: CheckedSource) => {
    const p = passages.find((x) => x.book_id === s.bookId && x.paragraph === s.paragraph);
    return !!p && [...telling(p.content)].filter((w) => said.has(w)).length >= 2;
  };
}
