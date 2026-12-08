// Quick checks on a reply before it is sent. No model call, so they add almost no time; if one
// fails, index.ts asks for ONE rewrite. (7 Dec 2026: a separate ledger call and a model grader per
// reply worked better but made replies 10–20 s slow; the owner asked to simplify.)
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { embedVector } from './embed.ts';

const sentencesOf = (t: string) => t.replace(/\s+/g, ' ').split(/(?<=[.!?;])\s+(?=["“‘(]?[A-Z])/).map((s) => s.trim()).filter((s) => s.split(' ').length >= 5);

const STOP = new Set('about above after again against also because been before being below between both could does doing during each from further have having into itself just more most other ought ours over same should some such than that their theirs them then there these they this those through under until very were what when where which while whom with would your yours yourself only even ever never thus therefore indeed rather'.split(' '));
const content = (s: string) => new Set((s.toLowerCase().match(/[a-z]{5,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 6)));
/** Share of a sentence's content words found in ONE earlier sentence: above this it is a repeat. */
const WORD_REUSE = 0.6;

const COACHING_END = /\b(you('|’)ve got this|believe in yourself|start (today|now)|take the first step|trust the process|keep going|you can do (it|this)|small steps?|be kind to yourself|the choice is yours|your journey|go forth|remember this)\b/i;
const QUESTIONERS = new Set(['socrates']);

export type Verdict = { ok: boolean; problems: string[]; scores: Record<string, number> };

export function evaluate(opts: { reply: string; philosopherId: string; name: string; mode: string; earlierReplies: string[] }): Verdict {
  const problems: string[] = [];
  const scores: Record<string, number> = {};
  const mine = sentencesOf(opts.reply);
  const recent = opts.earlierReplies.slice(-2).filter((t) => t.trim());

  // Sentences recycled from the last two replies.
  const before = recent.flatMap(sentencesOf);
  const reused: string[] = [];
  let worst = 0;
  for (const m of mine) {
    const cm = content(m);
    if (cm.size < 4) continue;
    for (const b of before) {
      const cb = content(b);
      const share = [...cm].filter((w) => cb.has(w)).length / cm.size;
      worst = Math.max(worst, share);
      if (share >= WORD_REUSE) {
        reused.push(`"${m}" repeats your earlier "${b}"`);
        break;
      }
    }
  }
  scores.max_sentence_word_reuse = Number(worst.toFixed(2));
  if (reused.length) problems.push(`You repeat what you already said: ${reused.slice(0, 2).join('; ')}.`);

  // Out of character: the thinker described in the third person ("Nietzsche holds…").
  const surname = opts.name.split(/\s+/).filter((w) => w.length > 3 && !/^(the|great)$/i.test(w)).pop();
  if (surname && new RegExp(`(^|[^a-z])${surname}(['’]s)? +(holds|does|says|argues|believes|thinks|would|wrote|saw|taught|claims)([^a-z]|$)`, 'i').test(opts.reply))
    problems.push(`It speaks of ${opts.name} in the third person. Speak as yourself, in the first person.`);

  // The same form of address again ("Companion, …", "My dear friend, …") — a tic, not a voice.
  const address = (t: string) => t.trim().match(/^(my (dear |good |young )?)?(companion|friend|brother|man|reader|seeker of knowledge)\b/i)?.[0]?.toLowerCase();
  const prevAddress = recent.length ? address(recent[recent.length - 1]) : undefined;
  if (address(opts.reply) && prevAddress) problems.push(`It opens with "${address(opts.reply)}" again, as your last reply did. Drop the form of address.`);

  // Coaching / motivational endings, and a closing question out of habit.
  const last = (opts.reply.trim().match(/[^.!?]+[.!?]["”’)]*\s*$/)?.[0] ?? '').trim();
  if (COACHING_END.test(last)) problems.push(`It ends on a motivational or coaching line ("${last}"). End when the thought ends.`);
  if (opts.mode === 'chat' && !QUESTIONERS.has(opts.philosopherId) && last.endsWith('?') && mine.length >= 3 && recent.length && recent[recent.length - 1].trim().endsWith('?'))
    problems.push('It ends with a question to them again, as a habit. Only ask if your argument needs their answer.');

  return { ok: problems.length === 0, problems, scores };
}

const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
/** For a source with no word-for-word support, or one the engine attaches itself: clearly on the point. */
export const STRICT = 0.86;

/**
 * Keep only cited passages whose meaning is actually close to what the reply says, not merely to the
 * topic: one embedding of the reply, compared with the passage vectors already stored in the database.
 */
export async function relevantSources<T extends { bookId?: string; paragraph?: number; unsupported?: boolean }>(
  admin: SupabaseClient,
  reply: string,
  sources: T[],
  /** Bar for a source whose supporting sentence was checked word for word; others must clear STRICT. */
  min = 0.8,
): Promise<{ kept: T[]; scores: number[] }> {
  if (!sources.some((s) => s.bookId)) return { kept: sources, scores: [] };
  const r = await embedVector(reply);
  if (!r) return { kept: sources, scores: [] };
  const rows = await Promise.all(
    sources.map((s) =>
      s.bookId ? admin.from('passages').select('embedding_small').eq('book_id', s.bookId).eq('paragraph', s.paragraph ?? -1).maybeSingle() : Promise.resolve({ data: null }),
    ),
  );
  const scores: number[] = [];
  const kept: T[] = [];
  sources.forEach((s, i) => {
    const raw = (rows[i].data as { embedding_small?: string | number[] } | null)?.embedding_small;
    const v = typeof raw === 'string' ? (JSON.parse(raw) as number[]) : raw;
    const c = s.bookId && v && v.length === r.length ? cos(r, v) : 1;
    scores.push(Number(c.toFixed(3)));
    // A passage that shares only the topic scores like unrelated text (≈0.80 or less) against the reply.
    if (c >= (s.unsupported ? STRICT : min)) kept.push(s);
  });
  return { kept, scores };
}
