// Mentor sessions, private debates ("Debate me") and Symposia — stored on the phone, with AI
// turns from the server's structured tasks (supabase/functions/chat/tasks.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { BOOKS } from '@/data/books';
import { byId } from '@/data/philosophers';
import { BusyError, LimitReachedError, NotConnectedError, newId, type Source } from '@/lib/chat';
import { removeSynced, setSynced } from '@/lib/cloud';
import { supabase } from '@/lib/supabase';

// ───────────────────────────── Types ─────────────────────────────

export type Turn = { role: 'user' | 'assistant'; text: string; at: number; sources?: Source[] };

export type MentorSession = {
  id: string;
  kind: 'mentor';
  philosopherId: string;
  belief: string;
  /** Questions asked so far, each with its hints and the user's answer (once given). */
  steps: { question: string; hints: string[]; answer?: string }[];
  assumptions: string[];
  done: boolean;
  reflection?: Reflection;
  createdAt: number;
  updatedAt: number;
};
export type Reflection = {
  arrived: string;
  assumptions: { text: string; status: 'questioned' | 'kept' | 'new' }[];
  tension: string;
  perspective: { philosopherId: string; text: string; label: string } | null;
  questions: string[];
};

export type DebateSession = {
  id: string;
  kind: 'debate';
  philosopherId: string;
  question: string;
  userSide: string;
  theirSide: string;
  rounds: number;
  turns: Turn[];
  hint: string;
  ended: boolean;
  summary?: Summary;
  createdAt: number;
  updatedAt: number;
};

export type SpeechKind = 'Opening' | 'Argument' | 'Counterargument' | 'Rebuttal' | 'Closing' | 'Answer' | 'Response';
export type Speech = { id: string; speaker: string; kind: SpeechKind; text: string; sources: Source[]; round: number; at: number; toChallenge?: string };
export type AudienceItem = { id: string; type: 'ask' | 'challenge'; text: string; target?: string; round: number; answered: boolean; at: number };

export type Symposium = {
  id: string;
  kind: 'symposium';
  question: string;
  members: string[];
  round: number; // 1..4 (round currently being spoken)
  roundDone: boolean;
  speeches: Speech[];
  audience: AudienceItem[];
  status: 'live' | 'paused' | 'ended';
  saved: boolean;
  summary?: Summary;
  createdAt: number;
  updatedAt: number;
  endedAt?: number;
};

export type Summary = {
  positions: { id: string; thesis: string; points: string[] }[];
  agreed: string;
  differed: string;
  concepts: string[];
  strengths: { id: string; kind: 'strength' | 'weak'; text: string }[];
  readFurther: { bookId: string; detail: string }[];
  reflection: string;
};

export type AnySession = MentorSession | DebateSession | Symposium;

export const ROUND_NAMES = ['Opening statements', 'Arguments', 'Rebuttals', 'Closing statements'];
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

// ───────────────────────────── Storage ─────────────────────────────

const key = (s: Pick<AnySession, 'kind' | 'id'>) => `session:${s.kind}:${s.id}`;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export async function saveSession<T extends AnySession>(s: T): Promise<T> {
  const next = { ...s, updatedAt: Date.now() };
  try {
    await setSynced(key(next), JSON.stringify(next));
  } catch {
    /* ignore */
  }
  notify();
  return next;
}

export async function loadSession<T extends AnySession>(kind: T['kind'], id: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(`session:${kind}:${id}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function deleteSession(s: Pick<AnySession, 'kind' | 'id'>) {
  try {
    await removeSynced(key(s));
  } catch {
    /* ignore */
  }
  notify();
}

export async function listSessions<K extends AnySession['kind']>(kind?: K): Promise<Extract<AnySession, { kind: K }>[]> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(kind ? `session:${kind}:` : 'session:'));
    const pairs = await AsyncStorage.multiGet(keys);
    return pairs
      .map(([, v]) => (v ? (JSON.parse(v) as AnySession) : null))
      .filter((x): x is Extract<AnySession, { kind: K }> => !!x)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

/** React hook: one stored session, reloaded whenever any session changes. */
export function useSession<T extends AnySession>(kind: T['kind'], id: string | undefined) {
  const [state, setState] = useState<{ id?: string; s: T | null | undefined }>({ s: undefined });
  useEffect(() => {
    if (!id) return;
    let alive = true;
    const load = () => loadSession<T>(kind, id).then((s) => alive && setState({ id, s }));
    load();
    listeners.add(load);
    return () => {
      alive = false;
      listeners.delete(load);
    };
  }, [kind, id]);
  return state.id === id ? state.s : undefined;
}

/** React hook: every stored session of a kind, newest first. */
export function useSessions<K extends AnySession['kind']>(kind: K) {
  const [list, setList] = useState<Extract<AnySession, { kind: K }>[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => listSessions(kind).then((l) => alive && setList(l));
    load();
    listeners.add(load);
    return () => {
      alive = false;
      listeners.delete(load);
    };
  }, [kind]);
  return list;
}

// ───────────────────────────── Server calls ─────────────────────────────

async function task<T>(name: string, body: Record<string, unknown>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await supabase.functions.invoke('chat', { body: { task: name, ...body } });
    if (!error) return data as T;
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 429) throw new LimitReachedError('limit');
    if (status === 402) throw new LimitReachedError('premium');
    if (status !== 503) throw new NotConnectedError(error.message);
    // The free AI is busy for some seconds: wait and try again before telling anyone.
    if (attempt === 2) throw new BusyError('busy');
    await new Promise((done) => setTimeout(done, 15_000));
  }
}

export function errorText(e: unknown, what = 'reply'): string {
  if (e instanceof LimitReachedError)
    return e.message === 'premium'
      ? 'This philosopher is part of Premium. Open Settings → Premium to try it free for 7 days.'
      : 'That’s today’s free session (one Mentor or Debate, and one Symposium, a day). Come back tomorrow, or try Premium in Settings for unlimited sessions.';
  if (e instanceof BusyError) return `The philosophers are busy for a minute — your ${what} is saved. Try again shortly.`;
  if (e instanceof NotConnectedError) return `No ${what} came back — check your internet connection and try again.`;
  return 'Something went wrong. Please try again.';
}

// Mentor
export async function newMentor(philosopherId: string, belief: string): Promise<MentorSession> {
  const now = Date.now();
  return saveSession({ id: newId(), kind: 'mentor', philosopherId, belief: belief.trim(), steps: [], assumptions: [], done: false, createdAt: now, updatedAt: now });
}

function mentorMessages(s: MentorSession) {
  const msgs: { role: string; content: string }[] = [{ role: 'user', content: s.belief }];
  for (const st of s.steps) {
    msgs.push({ role: 'assistant', content: st.question });
    if (st.answer) msgs.push({ role: 'user', content: st.answer });
  }
  return msgs;
}

export async function mentorNext(s: MentorSession): Promise<MentorSession> {
  const r = await task<{ question: string; hints: string[]; assumptions: string[]; done: boolean }>('mentor_turn', {
    philosopherId: s.philosopherId,
    belief: s.belief,
    messages: mentorMessages(s),
    asked: s.steps.length,
    first: s.steps.length === 0,
  });
  return saveSession({
    ...s,
    steps: [...s.steps, { question: r.question, hints: r.hints ?? [] }],
    assumptions: r.assumptions?.length ? r.assumptions : s.assumptions,
    done: !!r.done,
  });
}

export async function mentorReflect(s: MentorSession): Promise<MentorSession> {
  const r = await task<Reflection>('mentor_reflection', { philosopherId: s.philosopherId, belief: s.belief, messages: mentorMessages(s) });
  return saveSession({ ...s, done: true, reflection: r });
}

// Debate me
export async function newDebate(philosopherId: string, question: string, userSide: string): Promise<DebateSession> {
  const now = Date.now();
  return saveSession({ id: newId(), kind: 'debate', philosopherId, question: question.trim(), userSide: userSide.trim(), theirSide: '', rounds: 3, turns: [], hint: '', ended: false, createdAt: now, updatedAt: now });
}

export const debateRound = (s: DebateSession) => Math.min(s.rounds, Math.max(1, s.turns.filter((t) => t.role === 'assistant').length + (s.turns.at(-1)?.role === 'user' ? 1 : 0)));

export async function debateReply(s: DebateSession): Promise<DebateSession> {
  const r = await task<{ reply: string; stance: string; hint: string; sources: Source[] }>('debate_turn', {
    philosopherId: s.philosopherId,
    question: s.question,
    userSide: s.userSide,
    round: debateRound(s),
    rounds: s.rounds,
    messages: s.turns.map((t) => ({ role: t.role, content: t.text })),
    first: !s.turns.some((t) => t.role === 'assistant'),
  });
  return saveSession({
    ...s,
    theirSide: s.theirSide || r.stance || '',
    hint: r.hint || s.hint,
    turns: [...s.turns, { role: 'assistant', text: r.reply, at: Date.now(), sources: r.sources ?? [] }],
  });
}

// Never recommended as "Read further": assembled from notebooks after the author's death, not a work he published.
const NOT_RECOMMENDED = /will-to-power/;

function booksFor(ids: string[]) {
  return BOOKS.filter((b) => b.language === 'en' && !NOT_RECOMMENDED.test(b.id) && ids.some((i) => b.featuring.includes(i)))
    .slice(0, 24)
    .map((b) => ({ id: b.id, title: b.title, author: byId(b.author)?.name ?? '' }));
}

export async function debateSummary(s: DebateSession): Promise<DebateSession> {
  const p = byId(s.philosopherId);
  const transcript = [`QUESTION: ${s.question}`, `YOU argued: ${s.userSide}`, ...s.turns.map((t) => `${t.role === 'user' ? 'YOU' : (p?.name ?? '').toUpperCase()}: ${t.text}`)].join('\n');
  const r = await task<Summary>('summary', {
    question: s.question,
    sides: [{ id: 'you', name: 'You' }, { id: s.philosopherId, name: p?.name }],
    transcript,
    books: booksFor([s.philosopherId]),
  });
  return saveSession({ ...s, ended: true, summary: r });
}

// Symposium
export async function newSymposium(question: string, members: string[]): Promise<Symposium> {
  const now = Date.now();
  return saveSession({ id: newId(), kind: 'symposium', question: question.trim(), members, round: 1, roundDone: false, speeches: [], audience: [], status: 'live', saved: false, createdAt: now, updatedAt: now });
}

export function transcriptOf(s: Symposium, limit = 5500) {
  const lines: string[] = [];
  for (const sp of s.speeches) lines.push(`${byId(sp.speaker)?.name} (${sp.kind}, round ${sp.round}): ${sp.text}`);
  const text = lines.join('\n');
  return text.length > limit ? `…${text.slice(-limit)}` : text;
}

const ROUND_KIND: Record<number, [SpeechKind, SpeechKind]> = {
  1: ['Opening', 'Opening'],
  2: ['Argument', 'Counterargument'],
  3: ['Rebuttal', 'Rebuttal'],
  4: ['Closing', 'Closing'],
};
const SERVER_KIND: Record<SpeechKind, string> = {
  Opening: 'opening statement',
  Argument: 'argument',
  Counterargument: 'counterargument',
  Rebuttal: 'rebuttal',
  Closing: 'closing statement',
  Answer: 'answer',
  Response: 'challenge reply',
};

async function speak(s: Symposium, speaker: string, kind: SpeechKind, prompt = '', first = false): Promise<Speech> {
  const r = await task<{ text: string; sources: Source[] }>('symposium_turn', {
    question: s.question,
    members: s.members,
    speaker,
    round: s.round,
    kind: SERVER_KIND[kind],
    transcript: transcriptOf(s),
    prompt,
    first,
  });
  return { id: newId(), speaker, kind, text: r.text, sources: r.sources ?? [], round: s.round, at: Date.now() };
}

/**
 * Plays the next missing speech of the current round (one philosopher at a time, so the screen can
 * show "Nietzsche is preparing a rebuttal…"). Returns the updated symposium.
 */
export async function symposiumStep(s: Symposium): Promise<Symposium> {
  const inRound = s.speeches.filter((x) => x.round === s.round && !['Answer', 'Response'].includes(x.kind));
  if (inRound.length < s.members.length) {
    const speaker = s.members[inRound.length];
    const kinds = ROUND_KIND[s.round];
    const kind = inRound.length === 0 ? kinds[0] : kinds[1];
    const sp = await speak(s, speaker, kind, '', s.speeches.length === 0);
    const speeches = [...s.speeches, sp];
    const done = inRound.length + 1 >= s.members.length;
    return saveSession({ ...s, speeches, roundDone: done && !s.audience.some((a) => a.type === 'ask' && !a.answered) });
  }
  // Round speeches done: answer the audience's questions, one philosopher at a time.
  const q = s.audience.find((a) => a.type === 'ask' && !a.answered);
  if (q) {
    const answered = s.speeches.filter((x) => x.kind === 'Answer' && x.toChallenge === q.id).map((x) => x.speaker);
    const speaker = s.members.find((m) => !answered.includes(m));
    if (speaker) {
      const sp = { ...(await speak(s, speaker, 'Answer', q.text)), toChallenge: q.id };
      const allAnswered = answered.length + 1 >= s.members.length;
      const audience = allAnswered ? s.audience.map((a) => (a.id === q.id ? { ...a, answered: true } : a)) : s.audience;
      const pending = audience.some((a) => a.type === 'ask' && !a.answered);
      return saveSession({ ...s, speeches: [...s.speeches, sp], audience, roundDone: !pending });
    }
  }
  return saveSession({ ...s, roundDone: true });
}

/** A challenge is answered straight away: the challenged philosopher first, then the others. */
export async function symposiumChallengeStep(s: Symposium, challengeId: string): Promise<Symposium> {
  const c = s.audience.find((a) => a.id === challengeId);
  if (!c) return s;
  const order = [c.target!, ...s.members.filter((m) => m !== c.target)];
  const done = s.speeches.filter((x) => x.toChallenge === c.id).map((x) => x.speaker);
  const speaker = order.find((m) => !done.includes(m));
  if (!speaker) return saveSession({ ...s, audience: s.audience.map((a) => (a.id === c.id ? { ...a, answered: true } : a)) });
  const target = s.speeches.filter((x) => x.speaker === c.target).at(-1);
  const prompt = `to ${byId(c.target!)?.name}'s ${target ? `point "${target.text.slice(0, 200)}"` : 'argument'}: "${c.text}"`;
  const sp = { ...(await speak(s, speaker, 'Response', prompt)), toChallenge: c.id };
  const finished = done.length + 1 >= order.length;
  return saveSession({ ...s, speeches: [...s.speeches, sp], audience: finished ? s.audience.map((a) => (a.id === c.id ? { ...a, answered: true } : a)) : s.audience });
}

export async function symposiumSummary(s: Symposium): Promise<Symposium> {
  const r = await task<Summary>('summary', {
    question: s.question,
    sides: s.members.map((m) => ({ id: m, name: byId(m)?.name })),
    transcript: transcriptOf(s, 8500),
    books: booksFor(s.members),
  });
  return saveSession({ ...s, status: 'ended', endedAt: s.endedAt ?? Date.now(), summary: r });
}

// ───────────────────────────── Featured Symposium questions (Figma "Featured questions") ─────────────────────────────

export const FEATURED: { question: string; members: string[] }[] = [
  { question: 'What is true happiness?', members: ['nietzsche', 'marcus-aurelius'] },
  { question: 'Does free will exist?', members: ['spinoza', 'kant'] },
  { question: 'What makes a meaningful life?', members: ['camus', 'kierkegaard', 'aristotle'] },
  { question: 'Is suffering necessary for growth?', members: ['buddha', 'nietzsche', 'epictetus'] },
  { question: 'Should we fear death?', members: ['epicurus', 'socrates'] },
  { question: 'Is it better to be feared or loved?', members: ['machiavelli', 'confucius'] },
  { question: 'Can reason and faith agree?', members: ['ibn-rushd', 'al-ghazali'] },
  { question: 'Should you trust yourself or test yourself?', members: ['emerson', 'bacon'] },
  { question: 'Do we know our own minds?', members: ['jung', 'descartes', 'nietzsche'] },
  { question: 'Is a simple life the best life?', members: ['diogenes', 'seneca'] },
];

export const formatOf = (members: string[]) => (members.length > 2 ? 'Roundtable' : 'Classic debate');
