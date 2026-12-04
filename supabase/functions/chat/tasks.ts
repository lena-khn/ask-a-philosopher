// Structured philosopher tasks: Mentor (Socratic) sessions, private "Debate me", the Symposium
// (philosophers debating each other in four rounds) and the neutral summaries afterwards.
// Each returns JSON the app lays out exactly like the Figma screens.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { AllBusyError, cleanSpeech, complete, type ChatTurn } from './llm.ts';
import { onRecord } from './honest.ts';
import { MEMORIES } from './memories.ts';
import { checkSources, drawnOn, parseObject, passageBlock, searchPassages, str, strList, type Passage } from './passages.ts';
import { PERSONAS, dropCitations, personaBlock } from './personas.ts';

type Body = Record<string, unknown>;
type Ctx = { admin: SupabaseClient; userName: string };
type Result = { status: number; body: unknown };

const ok = (body: unknown): Result => ({ status: 200, body });
const bad = (msg: string): Result => ({ status: 400, body: { error: msg } });

const SOURCE_ITEM = {
  type: 'object',
  additionalProperties: false,
  required: ['label', 'kind', 'quote', 'passage_index'],
  properties: {
    label: { type: 'string' },
    kind: { type: 'string', enum: ['quotation', 'teaching', 'interpretation', 'uncertain'] },
    quote: { type: 'string' },
    passage_index: { type: 'integer' },
  },
};
const SOURCE_HELP = `"sources": 0-2 items {"label": "<book and section>", "kind": "quotation|teaching|interpretation|uncertain", "quote": "<exact words copied from a SOURCE PASSAGE when kind is quotation, else empty>", "passage_index": <number of the passage, or -1>}`;

const userTurns = (v: unknown, n = 12): ChatTurn[] =>
  (Array.isArray(v) ? v : []).slice(-n).map((m: { role?: string; content?: string }) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content ?? '').slice(0, 1200),
  }));

// Said last, because models follow best what they read last.
const aloud = (name: string) => `Now speak as ${name}, out loud and in the moment: short, plain sentences, "I" and "you", contractions. Argue from particulars: name a real decision, person, place or day from YOUR LIFE or SMALL TRUE THINGS YOU REMEMBER, or a plain case anyone knows, and tell it exactly as written there: no inner voices ("my gut told me", "my heart whispered"), no feelings, time of day or spoken words that nobody recorded. If they bring up something from your life, answer that first, plainly. Where your record is bad (deaths, slaves, broken promises), own it in so many words; never call many deaths few or worth it, and claim no shame or regret that is not written there.
BAD: "Ambition is the engine of progress; without it nations stagnate, yet the gains outweigh the cost." GOOD: "No, and you know it. You said honesty, then you told me about a lie you were proud of. Which of the two would you teach your son?"
Never open with "Friends", "Gentlemen", "I hold that" or "I admit". No slogans, no abstract nouns in a row, no summing up, no "Let us…". Keep to your real views. Then the JSON.`;

/** Rule 4: what they say of their own past must be on record (their life, their memories or their own pages). */
function truthful(id: string, reply: string, passages: Passage[]) {
  const p = PERSONAS[id];
  if (!MEMORIES[id]) return reply;
  return onRecord(reply, [p.life, p.mind, p.beliefs, p.never ?? '', ...MEMORIES[id], ...passages.map((x) => x.content)].join(' ')) || reply;
}

async function ask(turns: ChatTurn[], schema: Record<string, unknown>, maxTokens: number, effort: 'low' | 'medium' = 'low') {
  const obj = parseObject((await complete(turns, schema, maxTokens, 0.8, effort)).text);
  if (obj) return obj;
  // Cut off while thinking: once more, with less thinking.
  const again = parseObject((await complete(turns, schema, maxTokens, 0.8, 'low')).text);
  if (!again) throw new AllBusyError('unreadable reply');
  return again;
}

// ───────────────────────────── Mentor (Socratic) ─────────────────────────────

const MENTOR_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['question', 'hints', 'assumptions', 'done'],
  properties: {
    question: { type: 'string' },
    hints: { type: 'array', items: { type: 'string' } },
    assumptions: { type: 'array', items: { type: 'string' } },
    done: { type: 'boolean' },
  },
};

async function mentorTurn(b: Body, c: Ctx): Promise<Result> {
  const p = PERSONAS[String(b.philosopherId)];
  const belief = str(b.belief, 300);
  if (!p || !belief) return bad('Missing philosopher or starting belief.');
  const asked = Number(b.asked ?? 0);
  const rules = `MENTOR SESSION. ${c.userName ? `You are examining ${c.userName}'s` : "You are examining the user's"} starting belief: "${belief}".
You have asked ${asked} question(s) so far; aim for about 5 in total.
Your job now: ask exactly ONE short, probing question (max 35 words) in your own voice that tests an assumption hidden in what they said — use their own words, a homely example or a thought experiment. Start with a brief natural reaction to their last answer (a few words) when there is one. Ask it the way only ${p.name} would: from your own method and what you look for in people. Never lecture, never give or hint at your answer, never an either/or ("would they leave, or would they…"), never a question that answers itself.
BAD (a leading either/or): "Do you think people would really leave, or might they respect you more?" GOOD: "Who left, the last time you weren't nice?"
Also return:
- "hints": two one-sentence hints that help them think without giving the answer (the second a little more direct).
- "assumptions": the 1-3 hidden assumptions found in their belief and answers so far, each 2-6 words, in plain words (e.g. "Success is a comparison").
- "done": true only if they have clearly reached a revised view of their own, or ${asked >= 5 ? 'now (enough questions have been asked)' : 'never before question 4'}.
Reply as ONE JSON object: {"question": "...", "hints": ["...", "..."], "assumptions": ["..."], "done": false}. No markdown.`;
  const turns: ChatTurn[] = [{ role: 'system', content: personaBlock(p) }, { role: 'system', content: rules }, ...userTurns(b.messages)];
  if (turns.length === 2) turns.push({ role: 'user', content: belief });
  const o = await ask(turns, MENTOR_SCHEMA, 1200, 'medium');
  const question = cleanSpeech(str(o.question, 400));
  if (!question) throw new AllBusyError('empty question');
  return ok({ question, hints: strList(o.hints, 2, 240), assumptions: strList(o.assumptions, 3, 60), done: o.done === true || asked >= 6 });
}

const REFLECTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['arrived', 'assumptions', 'tension', 'perspective', 'questions'],
  properties: {
    arrived: { type: 'string' },
    assumptions: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['text', 'status'], properties: { text: { type: 'string' }, status: { type: 'string', enum: ['questioned', 'kept', 'new'] } } },
    },
    tension: { type: 'string' },
    perspective: {
      type: 'object',
      additionalProperties: false,
      required: ['philosopherId', 'text', 'label'],
      properties: { philosopherId: { type: 'string' }, text: { type: 'string' }, label: { type: 'string' } },
    },
    questions: { type: 'array', items: { type: 'string' } },
  },
};

async function mentorReflection(b: Body): Promise<Result> {
  const p = PERSONAS[String(b.philosopherId)];
  const belief = str(b.belief, 300);
  const transcript = userTurns(b.messages, 16);
  if (!p || !belief || !transcript.length) return bad('Nothing to reflect on yet.');
  const answers = transcript.filter((t) => t.role === 'user').map((t) => t.content);
  const others = Object.entries(PERSONAS).filter(([id]) => id !== b.philosopherId).map(([id, q]) => `${id} (${q.name})`).join(', ');
  const rules = `You write the private reflection at the end of a Socratic mentor session with ${p.name}. Neutral, warm, plain modern English; not in character. Never judge the person.
Starting belief: "${belief}".
Return ONE JSON object:
- "arrived": the sentence that best shows where they arrived, COPIED WORD FOR WORD from one of their own answers (their words, not yours).
- "assumptions": 2-4 items {"text": 2-6 words, "status": "questioned" (they questioned it), "kept" (they kept it) or "new" (a new idea they reached)}.
- "tension": one sentence naming the tension they noticed.
- "perspective": another philosopher's view that illuminates their conclusion: {"philosopherId": one of [${others}], "text": 1-2 sentences of that thinker's documented view, "label": "<book and section it comes from>"}. Only real, documented views.
- "questions": two short questions to keep asking themselves.
No markdown.`;
  const turns: ChatTurn[] = [
    { role: 'system', content: rules },
    { role: 'user', content: transcript.map((t) => `${t.role === 'user' ? 'THEM' : p.name.toUpperCase()}: ${t.content}`).join('\n') },
  ];
  const o = await ask(turns, REFLECTION_SCHEMA, 700);
  // "In your words" must really be their words.
  let arrived = str(o.arrived, 300).replace(/^["“]|["”]$/g, '');
  if (!answers.some((a) => a.toLowerCase().includes(arrived.toLowerCase())) || arrived.length < 4) arrived = answers[answers.length - 1] ?? '';
  const per = (o.perspective ?? {}) as Record<string, unknown>;
  const perId = PERSONAS[String(per.philosopherId)] ? String(per.philosopherId) : '';
  return ok({
    arrived,
    assumptions: (Array.isArray(o.assumptions) ? o.assumptions : [])
      .map((a: { text?: unknown; status?: unknown }) => ({ text: str(a?.text, 60), status: ['questioned', 'kept', 'new'].includes(String(a?.status)) ? String(a?.status) : 'questioned' }))
      .filter((a) => a.text)
      .slice(0, 4),
    tension: str(o.tension, 300),
    perspective: perId ? { philosopherId: perId, text: str(per.text, 320), label: str(per.label, 100) } : null,
    questions: strList(o.questions, 2, 160),
  });
}

// ───────────────────────────── Debate me (private) ─────────────────────────────

const DEBATE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['case', 'reply', 'stance', 'hint', 'sources'],
  properties: { case: { type: 'string' }, reply: { type: 'string' }, stance: { type: 'string' }, hint: { type: 'string' }, sources: { type: 'array', items: SOURCE_ITEM } },
};

async function debateTurn(b: Body, c: Ctx): Promise<Result> {
  const id = String(b.philosopherId);
  const p = PERSONAS[id];
  const question = str(b.question, 200);
  const userSide = str(b.userSide, 120);
  if (!p || !question) return bad('Missing debate question.');
  const round = Number(b.round ?? 1);
  const rounds = Number(b.rounds ?? 3);
  const turns0 = userTurns(b.messages);
  const lastUser = [...turns0].reverse().find((t) => t.role === 'user')?.content ?? userSide;
  const passages = await searchPassages(c.admin, id, `${question} ${lastUser}`);
  const rules = `PRIVATE DEBATE, round ${round} of ${rounds}. The question: "${question}". ${c.userName || 'The user'} argues: "${userSide || 'their own view'}". You argue YOUR documented position against theirs — with force, wit and fairness, as yourself.
Answer their latest point directly in 35-80 words — react to their actual words, like a live argument — then end with one sharp question back. Never concede just to be agreeable; concede a point only if the real you would. If they concede a point, acknowledge it graciously and press on. Never declare a winner.
Also return "stance": your position in 2-5 words (e.g. "Pity weakens us"), and "hint": one sentence of advice for THEM on the strongest counterargument they could make next (helpful and fair, written to them).
SOURCE PASSAGES:
${passageBlock(passages)}
Reply as ONE JSON object: {"case": "<private, never shown: the one particular thing you will point at: an everyday case, or a real event from your record>", "reply": "<built around that case>", "stance": "...", "hint": "...", ${SOURCE_HELP}}. No markdown.`;
  const turns: ChatTurn[] = [{ role: 'system', content: personaBlock(p, { talk: true }) }, { role: 'system', content: rules }, ...turns0, { role: 'system', content: aloud(p.name) }];
  const o = await ask(turns, DEBATE_SCHEMA, 1500, 'medium');
  const reply = truthful(id, dropCitations(id, cleanSpeech(str(o.reply, 1500))), passages);
  if (!reply) throw new AllBusyError('empty reply');
  return ok({ reply, stance: str(o.stance, 40), hint: str(o.hint, 240), sources: checkSources(o.sources, passages, p.name, 2).filter(drawnOn(reply, passages)) });
}

// ───────────────────────────── The Symposium ─────────────────────────────

const ROUND_KIND: Record<number, string> = { 1: 'opening statement', 2: 'argument', 3: 'rebuttal', 4: 'closing statement' };

const SPEECH_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['case', 'text', 'sources'],
  properties: { case: { type: 'string' }, text: { type: 'string' }, sources: { type: 'array', items: SOURCE_ITEM } },
};

async function symposiumTurn(b: Body, c: Ctx): Promise<Result> {
  const id = String(b.speaker);
  const p = PERSONAS[id];
  const question = str(b.question, 200);
  const members = (Array.isArray(b.members) ? b.members : []).map(String).filter((m) => PERSONAS[m]);
  if (!p || !question || members.length < 2) return bad('Missing symposium details.');
  const round = Math.min(4, Math.max(1, Number(b.round ?? 1)));
  const kind = String(b.kind ?? ROUND_KIND[round]); // opening statement / argument / counterargument / rebuttal / closing statement / answer / challenge reply
  const others = members.filter((m) => m !== id).map((m) => PERSONAS[m].name);
  const transcript = str(b.transcript, 6000);
  const prompt = str(b.prompt, 500); // a question or challenge from the audience
  const passages = await searchPassages(c.admin, id, `${question} ${prompt}`);
  const task =
    kind === 'answer'
      ? `${c.userName || 'A member of the audience'} asked you: "${prompt}". Answer it in your own voice in 40-90 words, and you may bring it back to the debate.`
      : kind === 'challenge reply'
        ? `${c.userName || 'A member of the audience'} challenges an argument: ${prompt}. Respond in 50-100 words — defend, refine or concede as the real you would.`
        : `Give your ${kind} in 50-95 words, spoken out loud to people in the room (no essay phrasing, no citing books or who recorded what).${kind === 'opening statement' ? ' State your position on the question clearly.' : ' Engage directly with what the others just said, by name.'}`;
  const rules = `THE SYMPOSIUM: a public debate on "${question}" between you and ${others.join(' and ')}. Round ${round} of 4. The audience is watching; no winner will be declared.
${task}
Speak as yourself to the others and the audience; keep your real views, even where they are unfashionable today. Do not speak for the other philosophers. If SO FAR already has you using an event or example, take a different one this time: another memory, or a plain everyday case.
SO FAR:
${transcript || '(nothing yet — you speak first)'}
SOURCE PASSAGES:
${passageBlock(passages)}
Reply as ONE JSON object: {"case": "<private, never shown: the one particular thing you will point at: an everyday case, or a real event from your record>", "text": "<built around that case>", ${SOURCE_HELP}}. No markdown.`;
  const o = await ask([{ role: 'system', content: personaBlock(p, { talk: true }) }, { role: 'user', content: rules }, { role: 'system', content: aloud(p.name) }], SPEECH_SCHEMA, 1400, 'medium');
  const text = truthful(id, dropCitations(id, cleanSpeech(str(o.text, 1400))), passages);
  if (!text) throw new AllBusyError('empty speech');
  return ok({ text, sources: checkSources(o.sources, passages, p.name, 2).filter(drawnOn(text, passages)).slice(0, 1) });
}

// ───────────────────────────── Neutral summary (Symposium + Debate me) ─────────────────────────────

const SUMMARY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['positions', 'agreed', 'differed', 'concepts', 'strengths', 'readFurther', 'reflection'],
  properties: {
    positions: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['id', 'thesis', 'points'], properties: { id: { type: 'string' }, thesis: { type: 'string' }, points: { type: 'array', items: { type: 'string' } } } },
    },
    agreed: { type: 'string' },
    differed: { type: 'string' },
    concepts: { type: 'array', items: { type: 'string' } },
    strengths: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['id', 'kind', 'text'], properties: { id: { type: 'string' }, kind: { type: 'string', enum: ['strength', 'weak'] }, text: { type: 'string' } } },
    },
    readFurther: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['bookId', 'detail'], properties: { bookId: { type: 'string' }, detail: { type: 'string' } } },
    },
    reflection: { type: 'string' },
  },
};

async function summary(b: Body): Promise<Result> {
  const question = str(b.question, 200);
  const sides = (Array.isArray(b.sides) ? b.sides : []) as { id?: string; name?: string }[];
  const transcript = str(b.transcript, 9000);
  const books = (Array.isArray(b.books) ? b.books : []) as { id?: string; title?: string; author?: string }[];
  if (!question || sides.length < 2 || !transcript) return bad('Nothing to summarise yet.');
  const ids = sides.map((s) => String(s.id));
  const rules = `Write a NEUTRAL summary of this debate on "${question}". Plain modern English, not in character. Declare NO winner and never say which worldview is right. Only use what was actually said, plus well-documented views of the thinkers.
Sides (use these ids exactly): ${sides.map((s) => `${s.id} = ${s.name}`).join('; ')}.
Return ONE JSON object:
- "positions": one per side {"id", "thesis": their position in one sentence (max 14 words), "points": 2 short supporting points they made (max 9 words each)}. A claim that is not historically true is worded as theirs ("Says he united Italy").
- "agreed": one sentence on where they agreed. "differed": one sentence on where they differed (name who held what).
- "concepts": 3-5 key concepts, 1-3 words each.
- "strengths": for each side one {"kind": "strength"} and one {"kind": "weak"} item, max 9 words: how the argument held up, not who was right.
- "readFurther": 0-2 items {"bookId": one of [${books.map((x) => x.id).join(', ')}], "detail": "<author · section or theme>"} — only ids from that list.
- "reflection": one open question for the reader to take away.
No markdown.`;
  const o = await ask([{ role: 'system', content: rules }, { role: 'user', content: transcript }], SUMMARY_SCHEMA, 900);
  const bookIds = new Set(books.map((x) => String(x.id)));
  return ok({
    positions: (Array.isArray(o.positions) ? o.positions : [])
      .map((x: { id?: unknown; thesis?: unknown; points?: unknown }) => ({ id: String(x?.id), thesis: str(x?.thesis, 160), points: strList(x?.points, 2, 90) }))
      .filter((x) => ids.includes(x.id) && x.thesis),
    agreed: str(o.agreed, 260),
    differed: str(o.differed, 260),
    concepts: strList(o.concepts, 5, 30),
    strengths: (Array.isArray(o.strengths) ? o.strengths : [])
      .map((x: { id?: unknown; kind?: unknown; text?: unknown }) => ({ id: String(x?.id), kind: x?.kind === 'weak' ? 'weak' : 'strength', text: str(x?.text, 90) }))
      .filter((x) => ids.includes(x.id) && x.text)
      .slice(0, 6),
    readFurther: (Array.isArray(o.readFurther) ? o.readFurther : [])
      .map((x: { bookId?: unknown; detail?: unknown }) => ({ bookId: String(x?.bookId), detail: str(x?.detail, 80) }))
      .filter((x) => bookIds.has(x.bookId))
      .slice(0, 2),
    reflection: str(o.reflection, 240),
  });
}

// ───────────────────────────── Dispatcher ─────────────────────────────

/** Which daily allowance a task uses, and whether this call opens a new session (counted once). */
export function taskUsage(task: string, b: Body): { kind: string; counts: boolean } | null {
  if (task === 'mentor_turn') return { kind: 'socratic', counts: b.first === true };
  if (task === 'debate_turn') return { kind: 'debate', counts: b.first === true };
  if (task === 'symposium_turn') return { kind: 'symposium', counts: b.first === true };
  if (task === 'mentor_reflection' || task === 'summary') return { kind: '', counts: false };
  return null;
}

export async function runTask(task: string, b: Body, c: Ctx): Promise<Result> {
  switch (task) {
    case 'mentor_turn':
      return mentorTurn(b, c);
    case 'mentor_reflection':
      return mentorReflection(b);
    case 'debate_turn':
      return debateTurn(b, c);
    case 'symposium_turn':
      return symposiumTurn(b, c);
    case 'summary':
      return summary(b);
    default:
      return bad('Unknown task.');
  }
}
