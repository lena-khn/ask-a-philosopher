// Shared by every reply type: find a philosopher's own passages, and check sources against them (rule 4).
//
// Finding passages (chat quality, stages 3–4): passages closest in MEANING to the question (Supabase's
// built-in gte-small model; see embed-passages) together with keyword matches. A keyword match must
// share at least two of the question's real words, so a passage that only happens to use one of them
// ("opponent", "carpentry") is not offered as grounding.
//
// Checking sources: a quotation must match its passage word for word; any other source that points
// at a passage must copy the sentence of that passage which supports the point ("support"), or it is
// dropped. A source that points at no passage never claims a book or section.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { embedVector } from './embed.ts';

export type Passage = { book_id: string; paragraph: number; section: string | null; content: string; title: string; translator: string | null };
export type ModelSource = { label?: string; kind?: string; quote?: string; support?: string; passage_index?: number };
export type CheckedSource = { label: string; kind: string; text?: string; bookId?: string; paragraph?: number; unsupported?: boolean };

export const PASSAGE_CHARS = 700;
/**
 * gte-small squeezes every score into a narrow band: in tests (6 Dec 2026, all 113,490 passages) the
 * passages that answered a question scored 0.81–0.94, unrelated ones 0.79–0.85. So a passage must clear
 * 0.81 AND be within 0.04 of the best match for that question.
 */
const MIN_SIMILARITY = 0.81;
const NEAR_BEST = 0.04;
/** Translators' footnotes and sidenotes are not the philosopher's words. */
const EDITORIAL = /^\s*(\[(footnote|sidenote|note|illustration)\b|\d+\s+see\b)|[-—]+\s*_?tr\._?\]?\s*$/i;
/** Nor are the editors' introductions, prefaces, notes and biographies around the text. */
const EDITORS_SECTION = /^\s*(introduction|introductory|preface|translator|editor|biographical|life of|memoir|notes?\b|footnotes|appendix|index|analysis|argument|foreword|prefatory|commentary|glossary|translator['’]s)/i;
/** Texts we prepared (tools/texts) carry no editors' sections, only our own note "About this …"; Musashi's "Preface" is his. */
const OUR_TEXTS = new Set(['the-book-of-five-rings', 'meditations-collier']);
const notTheirs = (p: Passage) =>
  EDITORIAL.test(p.content) || /^\s*about this/i.test(p.section ?? '') || (!OUR_TEXTS.has(p.book_id) && EDITORS_SECTION.test(p.section ?? ''));

const STOP = new Set(
  'about above after again against also although always among another anyone anything around because become been before being below between both cannot could does doing down during each either else even ever every from further have having here hers herself himself into itself just keep know like made make many might more most much must myself never only other ought ours over own really same shall should some still such than that their them then there these they thing things think this those though through thus tell told under until upon very want were what when where which while whom whose will with within without would your yours yourself feel felt life people person someone something why how who you exact exactly write wrote written writing said says quote quotation passage words word line lines book text actual actually original'.split(' '),
);
const stem = (w: string) => w.replace(/(ingly|edly|ings|ing|ness|ment|ies|ied|ed|es|s|ly)$/, '').slice(0, 7);

/** The question's real words (no common words), as stems. */
export function terms(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  return [...new Set(words.filter((w) => !STOP.has(w)).map(stem).filter((w) => w.length >= 3))];
}
const shared = (content: string, ts: string[]) => {
  const low = content.toLowerCase();
  return ts.filter((t) => new RegExp(`\\b${t}`).test(low)).length;
};

async function meaningOf(text: string): Promise<string | null> {
  const e = await embedVector(text); // shared model (embed.ts)
  return e ? `[${e.map((x) => x.toFixed(5)).join(',')}]` : null; // null: keyword search alone
}

const key = (p: Passage) => `${p.book_id}#${p.paragraph}`;

/**
 * Diogenes Laertius's Lives (filed under "diogenes") holds Epicurus's own letters and doctrines in
 * Book X, and every other philosopher's life besides. Epicurus searches that book for his parts;
 * Diogenes keeps only the Cynic parts, so he is never backed by someone else's life or letters.
 */
const BORROWED: Record<string, { from: string; keep: RegExp }> = {
  epicurus: { from: 'diogenes', keep: /epicur|men(œ|oe)ceus|herodotus|pythocles|doctrine|maxim/i },
};
const ONLY: Record<string, RegExp> = {
  diogenes: /diogenes|cynic|antisthenes|crates|monimus|onesicritus|metrocles|hipparchia|menippus|menedemus/i,
};

export async function searchPassages(admin: SupabaseClient, philosopherId: string, query: string, limit = 4): Promise<Passage[]> {
  const borrowed = BORROWED[philosopherId];
  const searchAs = borrowed?.from ?? philosopherId;
  const sectionOk = borrowed?.keep ?? ONLY[philosopherId];
  const ts = terms(query);
  const need = Math.min(2, ts.length);
  const out: Passage[] = [];
  const seen = new Set<string>();
  // Socrates does not appear in Plato's Laws (its speaker is an Athenian stranger): never his words.
  const notHis = (p: Passage) => (philosopherId === 'socrates' && /^(the )?laws\b/i.test(p.title)) || (!!sectionOk && !sectionOk.test(p.section ?? ''));
  // The same words in another edition of the same book count once.
  const sameText = (p: Passage) => norm(p.content).slice(0, 120);
  const add = (p: Passage) => {
    if (out.length >= limit || seen.has(key(p)) || seen.has(sameText(p)) || notHis(p) || notTheirs(p)) return;
    seen.add(key(p));
    seen.add(sameText(p));
    out.push(p);
  };

  // 1. Closest in meaning (once the passages have their fingerprints).
  const e = query.trim() ? await meaningOf(query) : null;
  if (e) {
    const { data } = await admin.rpc('search_passages_meaning', { p_philosopher: searchAs, p_embedding: e, p_query: query, p_limit: sectionOk ? 20 : 12 });
    const hits = ((data ?? []) as (Passage & { similarity: number })[]).filter((p) => !notTheirs(p));
    const best = hits[0]?.similarity ?? 0;
    for (const p of hits) if (p.similarity >= Math.max(MIN_SIMILARITY, best - NEAR_BEST)) add(p);
  }

  // 2. Keyword matches that share at least two of the question's real words (or its only one).
  if (out.length < limit && need > 0) {
    for (const q of [query, ts.join(' or ')]) {
      const { data } = await admin.rpc('search_passages', { p_philosopher: searchAs, p_query: q, p_limit: 12 });
      for (const p of (data ?? []) as Passage[]) if (shared(p.content, ts) >= need) add(p);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** Books whose words are not simply their author's own view: say what they are next to the passage. */
/** False for novels and plays, where a character speaks, not the author. */
export const ownVoice = (bookId: string) => !NOT_OWN_VOICE[bookId];

const NOT_OWN_VOICE: Record<string, string> = {
  'the-tragedies-of-seneca-translated-into-english-ve-57999': 'a play: a character speaks, not you',
  'two-tragedies-of-seneca-medea-and-the-daughters-of-46058': 'a play: a character speaks, not you',
  'maria-or-the-wrongs-of-woman-134': 'a novel: a character speaks, not you',
  'mary-a-fiction-16357': 'a novel: a character speaks, not you',
  'the-will-to-power-an-attempted-transvaluation-of-a-52914': 'your notebook jottings, arranged into a book by your sister after you stopped working',
  'the-will-to-power-an-attempted-transvaluation-of-a-52915': 'your notebook jottings, arranged into a book by your sister after you stopped working',
  'der-wille-zur-macht-eine-auslegung-alles-geschehen-60360': 'your notebook jottings, arranged into a book by your sister after you stopped working',
};

/** A short, readable source label: the book's main title (no subtitle or volume note) and its section. */
const SUBTITLE = /\s+(being|a new rendering|a translation|translated|together with|with the|an attempted|a book for|or,|in (two|three|four|five|six) volumes)\b.*$|,?\s*\(?vol(ume|\.)\s*\d.*$|\s*\(of \d+\)\s*$/i;
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'from']);
const tidyCase = (t: string) =>
  t === t.toUpperCase() && /[A-Z]/.test(t)
    ? t
        .toLowerCase()
        .split(/(\s+)/)
        .map((w, i) => (/^[ivxlc]+[.,:]?$/.test(w) ? w.toUpperCase() : i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
        .join('')
    : t;
export function sourceLabel(p: { title: string; section: string | null }): string {
  const title = p.title.replace(SUBTITLE, '').replace(/[\s,;:]+$/, '').trim() || p.title;
  let section = tidyCase((p.section ?? '').trim());
  if (section.length > 50) section = `${section.slice(0, 48).replace(/\s+\S*$/, '')}…`;
  const same = section && title.toLowerCase().includes(section.toLowerCase());
  return (section && !same ? `${title}, ${section}` : title).slice(0, 120);
}

export function passageBlock(passages: Passage[]): string {
  return passages.length
    ? passages
        .map((p, i) => `[${i}] ${p.title}${p.section ? `, ${p.section}` : ''}${p.translator ? ` (tr. ${p.translator})` : ''}${NOT_OWN_VOICE[p.book_id] ? ` [${NOT_OWN_VOICE[p.book_id]}]` : ''}:\n${p.content.slice(0, PASSAGE_CHARS)}`)
        .join('\n\n')
    : '(No passage in your texts matches this question. Don\'t cite a book; if you rely on what you documentably held, call it teaching.)';
}

export const norm = (t: string) => t.replace(/[“”"]/g, '"').replace(/[‘’]/g, "'").replace(/[_*]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const KINDS = new Set(['quotation', 'teaching', 'interpretation', 'uncertain']);

/**
 * Keep only sources the passages bear out. A quotation must match its passage word for word (else it
 * becomes "teaching", which then needs support); any source pointing at a passage must copy the
 * supporting sentence from it, or it is dropped; a source with no passage never names a book.
 */
export function checkSources(list: unknown, passages: Passage[], fallbackLabel: string, max = 3): CheckedSource[] {
  const out: CheckedSource[] = [];
  for (const s of Array.isArray(list) ? (list as ModelSource[]) : []) {
    if (!s || typeof s !== 'object' || !KINDS.has(String(s.kind))) continue;
    const idx = Number(s.passage_index);
    const p = Number.isInteger(idx) && idx >= 0 ? passages[idx] : undefined;
    const quote = String(s.quote ?? '');
    const support = String(s.support ?? '');
    const inP = (t: string, min: number) => !!p && t.trim().length >= min && norm(p.content).includes(norm(t));
    const exact = s.kind === 'quotation' && inP(quote, 4);
    const kind = s.kind === 'quotation' && !exact ? 'teaching' : String(s.kind);

    // A character in a novel or play is not the author speaking: never cite those passages as theirs.
    if (p && NOT_OWN_VOICE[p.book_id]) continue;
    if (p) {
      // The cited passage must really back the point. Free models often paraphrase the "support"
      // sentence instead of copying it, which used to drop good sources (7 Dec 2026). Now a source
      // without an exact support sentence is kept here and judged by MEANING against the reply
      // afterwards (checks.ts relevantSources), with a stricter bar.
      const unsupported = !exact && !inP(support, 15) && !inP(quote, 15);
      out.push({
        label: sourceLabel(p),
        kind,
        text: exact ? quote : undefined,
        bookId: p.book_id,
        paragraph: p.paragraph,
        ...(unsupported ? { unsupported: true } : {}),
      });
    } else {
      // Nothing in the library to show: no book or section is claimed.
      if (kind === 'quotation') continue;
      if (kind !== 'teaching') continue; // an interpretation with nothing behind it adds no card (every reply is already marked AI)
      out.push({ label: `${fallbackLabel}’s documented teaching`.slice(0, 120), kind });
    }
    if (out.length >= max) break;
  }
  // The same passage twice is one card (the exact quotation wins).
  const cards: CheckedSource[] = [];
  for (const c of out) {
    // Same passage, or two cards that would read identically (same book and section, no quotation).
    const k = cards.findIndex((o) => (c.bookId && o.bookId === c.bookId && o.paragraph === c.paragraph) || (o.label === c.label && !o.text && !c.text));
    if (k < 0) cards.push(c);
    else if (c.text && !cards[k].text) cards[k] = c;
  }
  return cards;
}

/** A passage as it reads on the page: italics marks and line breaks removed, words untouched. */
const display = (t: string) => t.replace(/[_*]/g, '').replace(/\s+/g, ' ').trim();
const sentences = (t: string) => display(t).split(/(?<=[.!?;:]["”’)]?)\s+(?=["“‘(]?[A-Z0-9])/).filter(Boolean);

/**
 * The exact words to show for "what exactly did you say…" (stage 3), taken from the passage itself.
 * If the model's chosen span is really in the passage, the whole sentences around it are shown;
 * otherwise the passage's sentences that best match the question. Null if the passage has nothing fit.
 */
export function quoteFromPassage(p: Passage, span: string, question: string, maxWords = 70): string | null {
  const ss = sentences(p.content);
  if (!ss.length) return null;
  const want = norm(span).replace(/^[.,;:!?'" ]+|[.,;:!?'" ]+$/g, '');
  const wc = (t: string) => (t.match(/\S+/g) ?? []).length;
  if (want.length >= 12 && norm(p.content).includes(want)) {
    // The shortest run of whole sentences that contains the span.
    for (let n = 1; n <= ss.length; n++)
      for (let i = 0; i + n <= ss.length; i++) {
        const run = ss.slice(i, i + n).join(' ');
        if (norm(run).includes(want)) return wc(run) <= maxWords * 1.5 ? run : null;
      }
  }
  // Fallback: the sentences that share most of the question's real words, in their original order.
  const ts = terms(question);
  const scored = ss.map((s, i) => ({ i, s, n: shared(s, ts) })).filter((x) => x.n > 0 && wc(x.s) <= maxWords);
  if (!scored.length) return null;
  const top = scored.sort((a, b) => b.n - a.n)[0];
  const out = [top];
  const next = ss[top.i + 1];
  if (next && wc(top.s) + wc(next) <= maxWords && wc(top.s) < 25) out.push({ i: top.i + 1, s: next, n: 0 });
  return out.map((x) => x.s).join(' ');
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
