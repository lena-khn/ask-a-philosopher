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
    .filter(({ s, p }) => p || String(s.label ?? '').trim() || s.kind === 'teaching' || s.kind === 'quotation')
    .slice(0, max)
    .map(({ s, p }) => {
      const quote = String(s.quote ?? '');
      const exact = s.kind === 'quotation' && p && quote.length > 3 && norm(p.content).includes(norm(quote));
      const given = String(s.label ?? '').trim();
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
