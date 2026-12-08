// Group chats with several philosophers. The daily limit (off for now) is counted on the phone here
// and enforced again on the server.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';
import { BusyError, LimitReachedError, NotConnectedError, newId, type ChatMsg, type Source } from '@/lib/chat';
import { removeSynced, setSynced } from '@/lib/cloud';

export const GROUP_MAX = 5;
export const GROUP_DAILY_REPLIES = 10;
/** Daily limits are switched off for now; flip to true when Premium launches. */
export const LIMITS_ON = false;

export type GroupSettings = { autoReply: boolean; respondToEachOther: boolean; brief: boolean };
export type Group = { id: string; name: string; members: string[]; settings: GroupSettings; createdAt: number };
/** A group message: `speaker` is a philosopher id, or undefined for you. */
export type GroupMsg = ChatMsg & { speaker?: string };

const GROUPS_KEY = 'groups';
const msgsKey = (id: string) => `groupchat:${id}`;
const today = () => new Date().toISOString().slice(0, 10);

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
async function writeJson(key: string, value: unknown): Promise<boolean> {
  try {
    await setSynced(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const listGroups = () => readJson<Group[]>(GROUPS_KEY, []);
export async function getGroup(id: string) {
  return (await listGroups()).find((g) => g.id === id);
}
export async function createGroup(members: string[], settings: GroupSettings, name: string): Promise<Group | null> {
  const g: Group = { id: newId(), name, members: members.slice(0, GROUP_MAX), settings, createdAt: Date.now() };
  const saved = await writeJson(GROUPS_KEY, [g, ...(await listGroups())]);
  return saved ? g : null;
}
export async function updateGroup(id: string, patch: Partial<Pick<Group, 'name' | 'settings'>>): Promise<Group | null> {
  const groups = (await listGroups()).map((g) => (g.id === id ? { ...g, ...patch } : g));
  await writeJson(GROUPS_KEY, groups);
  return groups.find((g) => g.id === id) ?? null;
}
export async function deleteGroup(id: string) {
  await writeJson(GROUPS_KEY, (await listGroups()).filter((g) => g.id !== id));
  try {
    await removeSynced(msgsKey(id));
  } catch {
    /* ignore */
  }
}
export const loadGroupMessages = (id: string) => readJson<GroupMsg[]>(msgsKey(id), []);
export const saveGroupMessages = (id: string, msgs: GroupMsg[]) => writeJson(msgsKey(id), msgs.slice(-120));

/** Philosopher replies used today across all groups. */
export async function repliesUsedToday(): Promise<number> {
  const u = await readJson<{ day: string; n: number }>('groupUsage', { day: today(), n: 0 });
  return u.day === today() ? u.n : 0;
}
async function countReply() {
  const n = await repliesUsedToday();
  await writeJson('groupUsage', { day: today(), n: n + 1 });
}

/** Who comes back at the others for a second word: anyone except whoever spoke last. */
export const secondWord = (speakers: string[]) => speakers[Math.floor(Math.random() * (speakers.length - 1))];

/** One philosopher's reply in a group conversation. */
export async function groupReply(group: Group, speaker: string, history: GroupMsg[], names: Record<string, string>): Promise<GroupMsg> {
  if (LIMITS_ON && (await repliesUsedToday()) >= GROUP_DAILY_REPLIES) throw new LimitReachedError('limit');
  // The transcript names who said what, so each philosopher can answer the others.
  const transcript = history.slice(-24).map((m) => ({
    role: m.speaker === speaker ? 'assistant' : 'user',
    content: m.speaker === speaker ? m.text : m.speaker ? `${names[m.speaker] ?? m.speaker}: ${m.text}` : m.text,
  }));
  // Speaking a second time in a row: say so, or the model would answer itself.
  if (history.at(-1)?.speaker === speaker) transcript.push({ role: 'user', content: '(You want to add one short thing to what the others said. Speak to one of them by name.)' });
  const { data, error } = await supabase.functions.invoke('chat', {
    body: { philosopherId: speaker, mode: 'group', messages: transcript, group: { members: group.members.map((m) => names[m] ?? m), brief: group.settings.brief } },
  });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 429) throw new LimitReachedError('limit');
    if (status === 402) throw new LimitReachedError('premium');
    if (status === 503) throw new BusyError('busy');
    throw new NotConnectedError(error.message);
  }
  const r = data as { reply?: string; sources?: Source[] };
  if (!r.reply?.trim()) throw new BusyError('empty');
  await countReply();
  return { id: newId(), role: 'assistant', text: r.reply.trim(), sources: r.sources ?? [], createdAt: Date.now(), speaker, mode: 'chat' };
}
