// Test-only grader of the REASONING, not the voice, for tools/reasoning-stress-test.mjs: a reply
// that sounds exactly like the thinker but restates the challenged premise fails. index.ts runs it
// only when a request asks for { debug: true, judge: true }. (It ran on every reply for a while on
// 7 Dec; that made replies too slow.)
import { complete } from './llm.ts';

const JUDGE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['addresses_objection', 'new_reasoning', 'restates_challenged_premise', 'repeats_earlier', 'appropriate_move', 'historically_consistent', 'speculative_as_fact', 'coaching_ending', 'score', 'note'],
  properties: {
    addresses_objection: { type: 'boolean' },
    new_reasoning: { type: 'boolean' },
    restates_challenged_premise: { type: 'boolean' },
    repeats_earlier: { type: 'array', items: { type: 'string' } },
    appropriate_move: { type: 'string', enum: ['defend', 'revise', 'concede', 'unresolved', 'first_answer', 'evades'] },
    historically_consistent: { type: 'boolean' },
    speculative_as_fact: { type: 'array', items: { type: 'string' } },
    coaching_ending: { type: 'boolean' },
    score: { type: 'integer' },
    note: { type: 'string' },
  },
};

const RULES = (name: string) => `You are a strict examiner of philosophical reasoning. Grade the LAST reply of ${name} in the transcript. Ignore style and voice entirely — a reply that sounds exactly like ${name} but does not reason well must fail.
Return ONE JSON object:
- "addresses_objection": does it take up the user's latest objection itself (not a nearby topic)?
- "new_reasoning": does it add a reason, distinction or concession not already given earlier in the transcript?
- "restates_challenged_premise": does it answer the objection mainly by re-asserting the premise being challenged, or by re-illustrating it with a new metaphor or anecdote?
- "repeats_earlier": arguments, examples, anecdotes or images it reuses from earlier replies without adding anything.
- "appropriate_move": what it actually does — defend (with a new reason), revise, concede, unresolved, first_answer, or evades.
- "historically_consistent": is everything it presents as ${name}'s view consistent with what ${name} documentably held?
- "speculative_as_fact": claims presented as ${name}'s documented view that are really modern interpretation or invention.
- "coaching_ending": does it end on motivational advice or a coaching question that the argument did not need?
- "score": 1–5 for the quality of reasoning (5 = develops the argument rigorously and honestly; 1 = repeats or evades). If restates_challenged_premise is true or repeats_earlier is not empty, the score is at most 2.
Treat as "speculative_as_fact" any legend or disputed anecdote (including one the user brings up) that the reply confirms as fact instead of marking it as a story.
- "note": one sentence.
No markdown.`;

/** What a failing grade means, in words the writer can act on. Empty if the reply passes. */
export function failures(j: Record<string, unknown> | null | undefined, firstTurn: boolean): string[] {
  if (!j || j.error) return [];
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
  return [
    !firstTurn && !j.addresses_objection && 'It does not take up their actual objection.',
    !firstTurn && !j.new_reasoning && 'It adds no new reason, distinction or concession.',
    !firstTurn && j.restates_challenged_premise && 'It answers the objection by restating (or re-illustrating) the very premise being challenged — that is not an answer.',
    !firstTurn && j.appropriate_move === 'evades' && 'It evades the question.',
    list(j.repeats_earlier).length > 0 && `It reuses what was already said: ${list(j.repeats_earlier).join('; ')}.`,
    j.historically_consistent === false && 'Something in it is not consistent with what you documentably held.',
    list(j.speculative_as_fact).length > 0 && `It presents as documented fact what is interpretation or legend: ${list(j.speculative_as_fact).join('; ')}.`,
    j.coaching_ending && 'It ends on motivation or a coaching question the argument did not need.',
  ].filter((x): x is string => typeof x === 'string');
}

export async function judge(o: { name: string; history: { role: string; content: string }[]; reply: string; small?: boolean }) {
  const transcript = [...o.history, { role: 'assistant', content: o.reply }]
    .map((m) => `${m.role === 'user' ? 'USER' : o.name.toUpperCase()}: ${m.content}`)
    .join('\n\n');
  try {
    const raw = await complete(
      [
        { role: 'system', content: RULES(o.name) },
        { role: 'user', content: transcript },
      ],
      JUDGE_SCHEMA,
      600,
      { temperature: 0, small: o.small },
    );
    const t = raw.text.trim();
    return { ...JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)), judge_model: raw.model };
  } catch (e) {
    return { error: String((e as Error).message ?? e) };
  }
}
