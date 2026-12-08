// Structured philosopher tasks: Mentor (Socratic) sessions, private "Debate me", the Symposium
// (philosophers debating each other in four rounds) and the neutral summaries afterwards.
// Each returns JSON the app lays out exactly like the Figma screens.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { AllBusyError, cleanSpeech, complete, type ChatTurn } from './llm.ts';
import { checkSources, parseObject, passageBlock, searchPassages, str, strList } from './passages.ts';
import { PERSONAS, personaBlock } from './personas.ts';

type Body = Record<string, unknown>;
type Ctx = { admin: SupabaseClient; userName: string };
type Result = { status: number; body: unknown };

const ok = (body: unknown): Result => ({ status: 200, body });
const bad = (msg: string): Result => ({ status: 400, body: { error: msg } });

const SOURCE_ITEM = {
  type: 'object',
  additionalProperties: false,
  required: ['label', 'kind', 'quote', 'support', 'passage_index'],
  properties: {
    label: { type: 'string' },
    kind: { type: 'string', enum: ['quotation', 'teaching', 'interpretation', 'uncertain'] },
    quote: { type: 'string' },
    support: { type: 'string' },
    passage_index: { type: 'integer' },
  },
};
const SOURCE_HELP = `"sources": 0-2 items {"label": "<book and section>", "kind": "quotation|teaching|interpretation|uncertain", "quote": "<exact words copied from a SOURCE PASSAGE when kind is quotation, else empty>", "support": "<for teaching: the sentence of that passage it rests on, copied exactly; else empty>", "passage_index": <number of the passage, or -1>}`;

const userTurns = (v: unknown, n = 12): ChatTurn[] =>
  (Array.isArray(v) ? v : []).slice(-n).map((m: { role?: string; content?: string }) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content ?? '').slice(0, 1200),
  }));

async function ask(turns: ChatTurn[], schema: Record<string, unknown>, maxTokens: number) {
  const raw = await complete(turns, schema, maxTokens);
  const obj = parseObject(raw.text);
  if (!obj) throw new AllBusyError('unreadable reply');
  return obj;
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
  // Owner, 8 Dec 2026: a session must end with an answer, not only questions. The last step draws the conclusion.
  const closing = asked >= 4;
  const rules = `MENTOR SESSION. ${c.userName ? `You are examining ${c.userName}'s` : "You are examining the user's"} starting belief: "${belief}".
You have asked ${asked} question(s) so far; the session has 4 questions and then a closing step.
Every step must move forward from their LAST answer: never ask the same question again in other words, and if they raised a worry or objection ("but won't they keep doing it?"), answer it with your teaching before you ask the next thing.
${closing ? `THIS IS THE CLOSING STEP — ask no new question. In 3-5 plain sentences, gather what they said into the conclusion their own answers have led to: say it clearly, using their words where you can, so they leave with an answer and not only questions. Then say in one or two sentences how YOU see it and why, from your philosophy. End with one short check such as "Is that where you have arrived?". Put all of this in "question" and set "done": true.` : `Your job now: ${p.name === 'Socrates' ? 'ask exactly ONE short, probing question (max 30 words) that tests an assumption hidden in what they said — use their own words, a homely example or a thought experiment. Never lecture, never give your answer.' : 'mentor them the way YOU actually taught — not as an average person and not as a coach. In 2–4 sentences (at most about 80 words), in your own voice, give them one step of your philosophy that bears on what they just said: a distinction, a teaching, an example from your own life or times, the way you would put it to a pupil or a friend. Then end with ONE question that makes them apply that step to their own case. Lead them toward the answer; do not hand over the final conclusion.'}`}
Also return:
- "hints": two one-sentence hints in your own voice and philosophy that help them think it through (the second a little more direct).
- "assumptions": the 1-3 hidden assumptions found in their belief and answers so far, each 2-6 words, in plain words (e.g. "Success is a comparison").
- "done": ${closing ? 'true (this is the closing step)' : 'false'}.
Reply as ONE JSON object: {"question": "...", "hints": ["...", "..."], "assumptions": ["..."], "done": false}. No markdown.`;
  const turns: ChatTurn[] = [{ role: 'system', content: personaBlock(p) }, { role: 'system', content: rules }, ...userTurns(b.messages)];
  if (turns.length === 2) turns.push({ role: 'user', content: belief });
  const o = await ask(turns, MENTOR_SCHEMA, closing ? 800 : 500);
  const question = cleanSpeech(str(o.question, closing ? 1200 : 500));
  if (!question) throw new AllBusyError('empty question');
  return ok({ question, hints: strList(o.hints, 2, 240), assumptions: strList(o.assumptions, 3, 60), done: closing });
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
  required: ['reply', 'stance', 'hint', 'sources'],
  properties: { reply: { type: 'string' }, stance: { type: 'string' }, hint: { type: 'string' }, sources: { type: 'array', items: SOURCE_ITEM } },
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
${round >= rounds ? 'THIS IS THE FINAL ROUND — close the debate, with no question back. In 70-130 plain words: answer their latest point, then say where the argument now stands: what they established, what you concede, and the conclusion you reach on the question, with your reason. They should leave with a clear answer to weigh.' : 'Answer their latest point directly in 50-110 words, then end with one sharp question back.'} Never concede just to be agreeable; concede a point only if the real you would. If they concede a point, acknowledge it graciously and press on. Never declare a winner.
Also return "stance": your position in 2-5 words (e.g. "Pity weakens us"), and "hint": one sentence of advice for THEM on the strongest counterargument they could make next (helpful and fair, written to them).
SOURCE PASSAGES:
${passageBlock(passages)}
Reply as ONE JSON object: {"reply": "...", "stance": "...", "hint": "...", ${SOURCE_HELP}}. No markdown.`;
  const turns: ChatTurn[] = [{ role: 'system', content: personaBlock(p) }, { role: 'system', content: rules }, ...turns0];
  const o = await ask(turns, DEBATE_SCHEMA, 700);
  const reply = cleanSpeech(str(o.reply, 1500));
  if (!reply) throw new AllBusyError('empty reply');
  return ok({ reply, stance: str(o.stance, 40), hint: str(o.hint, 240), sources: checkSources(o.sources, passages, p.name, 2).filter((s) => !s.unsupported).map(({ unsupported: _u, ...s }) => s) });
}

// ───────────────────────────── The Symposium ─────────────────────────────

const ROUND_KIND: Record<number, string> = { 1: 'opening statement', 2: 'argument', 3: 'rebuttal', 4: 'closing statement' };

const SPEECH_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['text', 'sources'],
  properties: { text: { type: 'string' }, sources: { type: 'array', items: SOURCE_ITEM } },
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
        : `Give your ${kind} in 60-110 words.${kind === 'opening statement' ? ' State your position on the question clearly.' : ' Engage directly with what the others just said, by name.'}${kind === 'closing statement' ? ' End with your final answer to the question in one clear sentence, so the audience leaves with a conclusion to weigh.' : ''}`;
  const rules = `THE SYMPOSIUM: a public debate on "${question}" between you and ${others.join(' and ')}. Round ${round} of 4. The audience is watching; no winner will be declared.
${task}
Speak as yourself to the others and the audience; keep your real views, even where they are unfashionable today. Do not speak for the other philosophers.
SO FAR:
${transcript || '(nothing yet — you speak first)'}
SOURCE PASSAGES:
${passageBlock(passages)}
Reply as ONE JSON object: {"text": "...", ${SOURCE_HELP}}. No markdown.`;
  const o = await ask([{ role: 'system', content: personaBlock(p) }, { role: 'user', content: rules }], SPEECH_SCHEMA, 600);
  const text = cleanSpeech(str(o.text, 1400));
  if (!text) throw new AllBusyError('empty speech');
  return ok({ text, sources: checkSources(o.sources, passages, p.name, 1).filter((s) => !s.unsupported).map(({ unsupported: _u, ...s }) => s) });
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
- "positions": one per side {"id", "thesis": their position in one sentence (max 14 words), "points": 2 short supporting points (max 9 words each)}.
- "agreed": one sentence on where they agreed. "differed": one sentence on where they differed (name who held what).
- "concepts": 3-5 key concepts, 1-3 words each.
- "strengths": for each side one {"kind": "strength"} and one {"kind": "weak"} item, max 9 words: how the argument held up, not who was right.
- "readFurther": 0-2 items {"bookId": one of [${books.map((x) => x.id).join(', ')}], "detail": "<author · section or theme>"} — only ids from that list.
- "reflection": what the strongest arguments leave the reader with, as a clear conclusion in 1-2 plain sentences (without naming a winner), then one question to keep thinking about.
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
    reflection: str(o.reflection, 420),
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
