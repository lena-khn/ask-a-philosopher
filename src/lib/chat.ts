// Talking to philosophers. The app never calls the AI directly: it calls the Supabase
// Edge Function `chat`, which holds the AI keys, searches the philosopher's own
// texts, and returns a reply with labelled sources (rule 1 and rule 4).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { removeSynced, setSynced } from '@/lib/cloud';

import { supabase } from '@/lib/supabase';

export type ClaimKind = 'quotation' | 'teaching' | 'interpretation' | 'uncertain';
export type Source = { label: string; kind: ClaimKind; bookId?: string; paragraph?: number; text?: string };
export type ChatMode = 'chat' | 'mentor' | 'debate' | 'ask' | 'explain' | 'group';
export type ChatMsg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: Source[];
  followups?: string[];
  createdAt: number;
  /** Which mode the message was sent in (chat / mentor / debate / ask). */
  mode?: ChatMode;
  /** For questions asked from the reader: the passage they were about. */
  context?: { bookId: string; bookTitle: string; paragraph: number; text: string };
};

// A philosopher can have several conversations: the general one (thread id = philosopher id) and one per
// book discussed from the library ("marcus-aurelius@meditations"). Each is stored as chat:<thread id>,
// so it syncs to the account like any other chat, and its name lives in chatMeta under the thread id.
export const threadId = (philosopherId: string, bookId?: string) => (bookId ? `${philosopherId}@${bookId}` : philosopherId);
export function parseThread(thread: string): { philosopherId: string; bookId?: string } {
  const at = thread.indexOf('@');
  return at < 0 ? { philosopherId: thread } : { philosopherId: thread.slice(0, at), bookId: thread.slice(at + 1) };
}

/** Route params that open a conversation (a book's chat opens with its book). */
export const chatParams = (c: { philosopherId: string; bookId?: string }) => (c.bookId ? { id: c.philosopherId, book: c.bookId } : { id: c.philosopherId });

export type ConversationSummary = { threadId: string; philosopherId: string; bookId?: string; last: ChatMsg; count: number; modes: ChatMode[] };

/** Every conversation on this phone, newest first (for the Chats inbox). */
export async function listConversations(): Promise<ConversationSummary[]> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('chat:'));
    const pairs = await AsyncStorage.multiGet(keys);
    const out: ConversationSummary[] = [];
    for (const [k, raw] of pairs) {
      const msgs = raw ? (JSON.parse(raw) as ChatMsg[]) : [];
      if (!msgs.length) continue;
      const thread = k.slice(5);
      out.push({ threadId: thread, ...parseThread(thread), last: msgs[msgs.length - 1], count: msgs.length, modes: [...new Set(msgs.map((m) => m.mode ?? 'chat'))] });
    }
    return out.sort((a, b) => b.last.createdAt - a.last.createdAt);
  } catch {
    return [];
  }
}

/** Adds messages to a philosopher's conversation (used by the reader's Ask panel). */
export async function appendToConversation(philosopherId: string, msgs: ChatMsg[]) {
  const existing = await loadConversation(philosopherId);
  await saveConversation(philosopherId, [...existing, ...msgs]);
}
export type Reply = { reply: string; sources: Source[]; followups: string[] };

export class NotConnectedError extends Error {}
export class LimitReachedError extends Error {}
/** Every free AI engine is at its rate limit right now; try again in a minute. */
export class BusyError extends Error {}

/** `thread` is a philosopher id (their general chat) or a book chat's thread id (see threadId). */
const key = (thread: string) => `chat:${thread}`;
/** Builds a message with a fresh id and timestamp (kept out of components for render purity). */
export function makeMsg(role: ChatMsg['role'], text: string, extra: Partial<ChatMsg> = {}): ChatMsg {
  return { id: newId(), role, text, createdAt: Date.now(), ...extra };
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export async function loadConversation(philosopherId: string): Promise<ChatMsg[]> {
  try {
    const raw = await AsyncStorage.getItem(key(philosopherId));
    return raw ? (JSON.parse(raw) as ChatMsg[]) : [];
  } catch {
    return [];
  }
}

export async function saveConversation(philosopherId: string, messages: ChatMsg[]) {
  try {
    await setSynced(key(philosopherId), JSON.stringify(messages.slice(-80)));
  } catch {
    /* ignore */
  }
}

/** Ask the server for the philosopher's reply. `context` carries a selected passage for Ask / Explain. */
export async function askPhilosopher(opts: {
  philosopherId: string;
  mode: ChatMode;
  history: Pick<ChatMsg, 'role' | 'text'>[];
  context?: { bookId: string; paragraph: number; text: string };
  /** Title of the book they came from ("Discuss this book"). */
  about?: string;
}): Promise<Reply> {
  const { data, error } = await supabase.functions.invoke('chat', {
    body: {
      philosopherId: opts.philosopherId,
      mode: opts.mode,
      messages: opts.history.slice(-20).map((m) => ({ role: m.role, content: m.text })),
      context: opts.context,
      about: opts.about,
    },
  });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 429) throw new LimitReachedError('limit');
    if (status === 402) throw new LimitReachedError('premium');
    if (status === 503) throw new BusyError('busy');
    // Function not deployed yet, or no network.
    throw new NotConnectedError(error.message);
  }
  const r = data as Partial<Reply>;
  if (!r.reply?.trim()) throw new BusyError('empty');
  return { reply: r.reply.trim(), sources: r.sources ?? [], followups: r.followups ?? [] };
}

export const KIND_LABEL: Record<ClaimKind, string> = {
  quotation: 'Direct quotation',
  teaching: 'Documented teaching',
  interpretation: 'AI interpretation',
  uncertain: 'Uncertain',
};

// ───────── Chat options (Figma "Chat — Options"): rename, pin, delete ─────────

export type ChatMeta = { title?: string; pinned?: boolean };
const META_KEY = 'chatMeta';

export async function getChatMeta(): Promise<Record<string, ChatMeta>> {
  try {
    const raw = await AsyncStorage.getItem(META_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ChatMeta>) : {};
  } catch {
    return {};
  }
}

export async function setChatMeta(philosopherId: string, patch: ChatMeta) {
  const all = await getChatMeta();
  all[philosopherId] = { ...all[philosopherId], ...patch };
  try {
    await setSynced(META_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
  return all[philosopherId];
}

export async function deleteConversation(philosopherId: string) {
  try {
    await removeSynced(key(philosopherId));
    const all = await getChatMeta();
    delete all[philosopherId];
    await setSynced(META_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

/** "Report a problem with this answer" — goes to the moderators (answer_reports table). */
export async function reportAnswer(philosopherId: string, answer: string, reason: string) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('signed out');
  const { error } = await supabase.from('answer_reports').insert({ user_id: data.user.id, philosopher_id: philosopherId, answer: answer.slice(0, 4000), reason });
  if (error) throw error;
}
