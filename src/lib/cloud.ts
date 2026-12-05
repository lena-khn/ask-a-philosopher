// Chat history kept in the account (Supabase table `user_data`), so people continue where they left off
// on any phone or on the web. The phone stays the working copy: every save goes to the phone first, then
// up to the account in the background. At login (and when the app comes back to the front) the account's
// copy is pulled down. Newest copy of each item wins. Row Level Security keeps each person's rows private.
//
// Synced: philosopher chats (chat:…), groups and their messages (groups, groupchat:…),
// Mentor/Debate/Symposium sessions (session:…) and chat names/pins (chatMeta).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

export const isSynced = (k: string) =>
  k === 'chatMeta' || k === 'groups' || k.startsWith('chat:') || k.startsWith('groupchat:') || k.startsWith('session:');

/** Per account on this phone: which version of each item we have (server time, ms), and saves still to upload. */
export const STAMPS_KEY = 'cloudStamps';
export const PENDING_KEY = 'cloudPending';

type Stamps = Record<string, number>;

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// One change at a time, so stamps and pending lists never overwrite each other.
let chain: Promise<unknown> = Promise.resolve();
const serial = <T,>(job: () => Promise<T>): Promise<T> => {
  const next = chain.then(job, job);
  chain = next.catch(() => undefined);
  return next;
};

async function userId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/** Upload (or delete) one item. Returns false when offline or not logged in, so it can be retried later. */
async function upload(uid: string, key: string, raw: string | null, stamps: Stamps): Promise<boolean> {
  try {
    if (raw === null) {
      const { error } = await supabase.from('user_data').delete().eq('user_id', uid).eq('key', key);
      if (error) return false;
      delete stamps[key];
      return true;
    }
    const { data, error } = await supabase
      .from('user_data')
      .upsert({ user_id: uid, key, value: JSON.parse(raw), updated_at: new Date().toISOString() })
      .select('updated_at')
      .single();
    if (error || !data) return false;
    stamps[key] = Date.parse(data.updated_at as string);
    return true;
  } catch {
    return false;
  }
}

function push(key: string, raw: string | null) {
  void serial(async () => {
    const uid = await userId();
    if (!uid) return;
    const stamps = await readJson<Stamps>(STAMPS_KEY, {});
    const ok = await upload(uid, key, raw, stamps);
    const pending = new Set(await readJson<string[]>(PENDING_KEY, []));
    if (ok) pending.delete(key);
    else pending.add(key);
    await AsyncStorage.multiSet([
      [STAMPS_KEY, JSON.stringify(stamps)],
      [PENDING_KEY, JSON.stringify([...pending])],
    ]);
  });
}

/** Save on the phone, then copy to the account. Use instead of AsyncStorage.setItem for synced keys. */
export async function setSynced(key: string, raw: string) {
  await AsyncStorage.setItem(key, raw);
  if (isSynced(key)) push(key, raw);
}

/** Remove from the phone and from the account. */
export async function removeSynced(key: string) {
  await AsyncStorage.removeItem(key);
  if (isSynced(key)) push(key, null);
}

type Item = { id?: string; createdAt?: number };

/**
 * A phone that chatted before this was built, meeting the same chat already in the account: keep the messages
 * of both (matched by id, in time order) instead of letting one copy replace the other.
 * Returns null when there is nothing to merge (not message lists, or no messages only the phone has).
 */
function mergeLists(localRaw: string, remote: unknown): Item[] | null {
  try {
    const local = JSON.parse(localRaw) as unknown;
    if (!Array.isArray(local) || !Array.isArray(remote)) return null;
    const isMsg = (x: unknown): x is Item => !!x && typeof x === 'object' && typeof (x as Item).id === 'string';
    if (!local.every(isMsg) || !remote.every(isMsg)) return null;
    const seen = new Set(remote.map((m) => m.id));
    const extra = local.filter((m) => !seen.has(m.id));
    if (!extra.length) return null;
    return [...remote, ...extra].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)).slice(-120);
  } catch {
    return null;
  }
}

const pulledListeners = new Set<() => void>();
/** Screens that are open can refresh when newer chats arrive from the account. */
export function onCloudPulled(l: () => void) {
  pulledListeners.add(l);
  return () => void pulledListeners.delete(l);
}

/**
 * Bring the account's chat history to this phone (and upload anything the phone has that the account doesn't).
 * Items deleted on another device are removed here too.
 */
export function pullChats(uid: string): Promise<void> {
  return serial(async () => {
    try {
      const stamps = await readJson<Stamps>(STAMPS_KEY, {});
      const pending = new Set(await readJson<string[]>(PENDING_KEY, []));

      // 1. Saves that couldn't be uploaded earlier (offline) go first, so they aren't overwritten.
      for (const key of [...pending]) {
        if (await upload(uid, key, await AsyncStorage.getItem(key), stamps)) pending.delete(key);
      }

      // 2. What the account has.
      const { data, error } = await supabase.from('user_data').select('key, value, updated_at').eq('user_id', uid).range(0, 4999);
      if (error || !data) return;
      const remote = new Map(data.map((r) => [r.key as string, r]));
      let changed = false;

      for (const [key, row] of remote) {
        if (pending.has(key)) continue;
        const at = Date.parse(row.updated_at as string);
        if (!stamps[key] || at > stamps[key]) {
          const mine = stamps[key] ? null : await AsyncStorage.getItem(key);
          const merged = mine ? mergeLists(mine, row.value) : null;
          await AsyncStorage.setItem(key, JSON.stringify(merged ?? row.value));
          stamps[key] = at;
          changed = true;
          // This phone had messages the account didn't: send the combined list back up.
          if (merged) await upload(uid, key, JSON.stringify(merged), stamps);
        }
      }

      // 3. What only the phone has: deleted elsewhere (we had synced it before) or never uploaded yet.
      const local = (await AsyncStorage.getAllKeys()).filter(isSynced);
      for (const key of local) {
        if (remote.has(key) || pending.has(key)) continue;
        if (stamps[key]) {
          await AsyncStorage.removeItem(key);
          delete stamps[key];
          changed = true;
        } else if (!(await upload(uid, key, await AsyncStorage.getItem(key), stamps))) {
          pending.add(key);
        }
      }

      await AsyncStorage.multiSet([
        [STAMPS_KEY, JSON.stringify(stamps)],
        [PENDING_KEY, JSON.stringify([...pending])],
      ]);
      if (changed) pulledListeners.forEach((l) => l());
    } catch {
      /* offline: the phone's copy is used until next time */
    }
  });
}

/** Wait for the pull, but never longer than `ms` (a slow network must not keep the app on the splash screen). */
export function pullChatsWithin(uid: string, ms: number): Promise<void> {
  return Promise.race([pullChats(uid), new Promise<void>((done) => setTimeout(done, ms))]);
}

// Coming back to the app: catch up with chats written on another device (at most once a minute).
let lastPull = 0;
AppState.addEventListener('change', (state) => {
  if (state !== 'active' || Date.now() - lastPull < 60_000) return;
  lastPull = Date.now();
  userId()
    .then((uid) => (uid ? pullChats(uid) : undefined))
    .catch(() => undefined);
});
