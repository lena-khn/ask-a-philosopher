// Rule 4, enforced in code: a philosopher may only tell things about themselves that are on record.
// Free models like to add "I felt the same when I left my father's throne"; such a sentence is taken out
// unless it tells one of the documented memories.
const wordsOf = (t: string) => new Set((t.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []).map((w) => w.replace(/(ed|ing|es|s)$/, '')));

/** How many telling words two texts share. */
export const overlap = (a: string, b: string) => {
  const x = wordsOf(a);
  return [...wordsOf(b)].filter((w) => x.has(w)).length;
};

/** Did they ask about the philosopher's own life or views? */
export const asksAboutYou = (t: string) => /\b(you|your|yours|u|ur)\b/i.test(t);

// "I felt that same…", "I once…", "when I…", "I too…", "I've worn it too", "my own…" — claims about one's past.
const PAST =
  /\b(I|me)\s+(once|too|also|felt|feared|faced|knew|left|lost|walked|crossed|stood|fought|learned|watched|spent|carried|dreamed|wept|burned|saw|had|was|did|used to)\b|\bI['’]ve\s+(been|felt|known|seen|worn|lost|had|walked|faced|stood)\b|\b(when|as|before|after|until) I\b|\bmy own (father|mother|son|men|youth|fear)\b|\bthat same (fire|fear|tremor|weight|doubt)\b/i;

// "You say you…", "You're curious about…": saying their sentence back to them.
const ECHO = /^(so,? )?(you say|you said|you feel|you are|you['’]re|you mention|you asked|you ask|you want|you tell|you keep|you think|i hear|i see)/i;

/** Did they ask what an idea means, or how or why something is so? */
export const asksIdea = (t: string) =>
  /\b(explain|what does .{2,60} mean|what do you mean|meaning of|teach me|tell me about (your|the)|define)\b/i.test(t) ||
  // "why does she hate me" is about their life, not about an idea.
  (/\b(what (is|are|was|were|do you (think|believe) (of|about))|what['’]?s (the|your|an?)|why (is|are|do|did)|how (does|do you (explain|see)|is|are))\b/i.test(t) && !/\b(i|im|i['’]m|me|my|mine|we|us|our)\b/i.test(t));

/** Removes unbacked claims about the past, and an opening line that only repeats what the person said. */
export function honest(reply: string, theirs: string, backed: boolean): string {
  let parts: string[] = reply.match(/[^.!?…]+[.!?…]+["”’)]*\s*|[^.!?…]+$/g) ?? [reply];
  if (!backed) {
    const kept = parts.filter((p) => !PAST.test(p));
    if (kept.join('').trim().length >= 12) parts = kept;
  }
  if (parts.length > 1) {
    const first = [...wordsOf(parts[0])];
    const t = wordsOf(theirs);
    const bar = ECHO.test(parts[0].trim()) ? 0.4 : 0.8;
    if (first.length >= 2 && first.filter((w) => t.has(w)).length / first.length >= bar && !/\?/.test(parts[0])) parts = parts.slice(1);
  }
  return parts.join('').trim();
}

/** Did they ask about the philosopher's own life ("were you ever poor?", "did your father love you?")? */
export const asksAboutLife = (t: string) =>
  /\b(were|did|have|had|was|when did|where did) (you|u)\b(?! (say|mean|hear|read|know that|know what))|\bare you (married|alive|dead|rich|poor|happy|lonely)\b|\byour (life|childhood|youth|mother|father|parents|family|brother|sister|wife|husband|son|daughter|children|friend|teacher|school|death|home)/i.test(t);

const CLAIM = /\b(I|me|my|we|our)\b[^.!?]*\b(was|were|had|did|became|never|felt|left|lost|went|knew|wrote|won|fought|grew|came|took|gave|made|told|saw|\p{L}{3,}ed)\b|\bstill\b[^.!?]*\b(I|me|my)\b/iu;

// "My gut told me…", "my heart whispered": nobody recorded these inner voices.
const INNER = /\bI (thought|imagined|assumed|expected) (my|that|the|I)\b|\bmy (own )?(gut|heart|soul|instinct|stomach|bones|ambition|impulse)\b[^.!?]{0,40}\b(told|whispered|urged|said|warned|knew|screamed|cried|begged)\b/i;

/** About their life, only what is on record may be said: a sentence that shares nothing with it is removed. */
export function onRecord(reply: string, record: string): string {
  const parts: string[] = reply.match(/[^.!?…]+[.!?…]+["”’)]*\s*|[^.!?…]+$/g) ?? [reply];
  return parts
    .filter((p) => !INNER.test(p) || overlap(record, p) >= 8)
    .filter((p) => /\?["”’)]*\s*$/.test(p) || !CLAIM.test(p) || overlap(record, p) >= 2)
    .join('')
    .trim();
}
