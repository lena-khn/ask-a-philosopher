// One phone, several accounts: chats, notes, highlights and progress kept on the phone belong to whoever was
// logged in. When someone else logs in, the previous person's data is put aside and theirs is brought back.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { resetProfileCache } from '@/lib/profile';

const OWNER = 'dataOwner';
const EXACT = new Set(['chatMeta', 'groups', 'groupUsage', 'highlights', 'bookmarks', 'notebook', 'profilePrefs', 'lastRead', 'recentSearches', 'memoryOn', 'cloudStamps', 'cloudPending']);
const PREFIXES = ['chat:', 'groupchat:', 'session:', 'progress:'];

/** Is this key one person's own data (not a reading setting, and never the login itself)? */
export const isPersonal = (k: string) => EXACT.has(k) || PREFIXES.some((p) => k.startsWith(p));

let claimed: string | null = null;
let queue: Promise<void> = Promise.resolve();

async function claim(uid: string) {
  if (claimed === uid) return;
  try {
    const owner = await AsyncStorage.getItem(OWNER);
    if (owner && owner !== uid) {
      const keys = await AsyncStorage.getAllKeys();
      const mine = keys.filter(isPersonal);
      const pairs = await AsyncStorage.multiGet(mine);
      await AsyncStorage.multiSet(pairs.filter((p): p is [string, string] => p[1] !== null).map(([k, v]) => [`u:${owner}:${k}`, v] as [string, string]));
      await AsyncStorage.multiRemove(mine);
      const prefix = `u:${uid}:`;
      const kept = keys.filter((k) => k.startsWith(prefix));
      const back = await AsyncStorage.multiGet(kept);
      await AsyncStorage.multiSet(back.filter((p): p is [string, string] => p[1] !== null).map(([k, v]) => [k.slice(prefix.length), v] as [string, string]));
      await AsyncStorage.multiRemove(kept);
      resetProfileCache();
    }
    if (owner !== uid) await AsyncStorage.setItem(OWNER, uid);
    claimed = uid;
  } catch {
    /* storage unavailable: nothing to separate */
  }
}

/** Call before showing anything to a logged-in person. */
export function claimDevice(uid: string): Promise<void> {
  queue = queue.then(() => claim(uid));
  return queue;
}

/** Removes the current person's data from this phone (other people's stays). */
export async function clearMyDeviceData() {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter(isPersonal));
}
