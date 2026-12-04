// Small persisted state: reader preferences and reading progress.
// Everything is wrapped so a storage failure never breaks the app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type ReaderPrefs = { theme: 'dark' | 'light'; size: number };
// Figma reader body is Pochaevsk 12; the slider steps up from there.
export const DEFAULT_PREFS: ReaderPrefs = { theme: 'dark', size: 17 };
export const TEXT_SIZES = [14, 16, 17, 19, 22, 26];

export type Progress = { bookId: string; paragraph: number; total: number; updatedAt: number };

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}
async function write(key: string, value: unknown) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function useReaderPrefs() {
  const [prefs, setPrefs] = useState<ReaderPrefs>(DEFAULT_PREFS);
  useEffect(() => {
    read('readerPrefs', DEFAULT_PREFS).then(setPrefs);
  }, []);
  const update = useCallback((patch: Partial<ReaderPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      write('readerPrefs', next);
      return next;
    });
  }, []);
  return [prefs, update] as const;
}

// Reading progress is saved on the phone first (works offline), then synced to the
// account at most every few seconds per book.
const lastSync = new Map<string, number>();
const SYNC_EVERY_MS = 5000;

export async function saveProgress(p: Progress) {
  await write(`progress:${p.bookId}`, p);
  await write('lastRead', { bookId: p.bookId });
  const wait = SYNC_EVERY_MS - (Date.now() - (lastSync.get(p.bookId) ?? 0));
  if (wait > 0) {
    // Too soon: send the newest place once the pause is over, so where you stop is never lost.
    const t = pending.get(p.bookId);
    if (t) clearTimeout(t);
    pending.set(p.bookId, setTimeout(() => syncProgress(p), wait));
    return;
  }
  await syncProgress(p);
}

const pending = new Map<string, ReturnType<typeof setTimeout>>();
async function syncProgress(p: Progress) {
  pending.delete(p.bookId);
  lastSync.set(p.bookId, Date.now());
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    await supabase.from('reading_progress').upsert({
      user_id: userId,
      book_id: p.bookId,
      paragraph: p.paragraph,
      total: p.total,
      updated_at: new Date(p.updatedAt).toISOString(),
    });
  } catch {
    /* offline — the local copy is kept and synced next time */
  }
}

/** After sign-in, bring down progress from other devices when it is newer than this phone's. */
export async function pullProgress(userId: string) {
  try {
    const { data, error } = await supabase.from('reading_progress').select('book_id, paragraph, total, updated_at').eq('user_id', userId);
    if (error || !data) return;
    let newest: { bookId: string; at: number } | null = null;
    for (const row of data) {
      const remote: Progress = { bookId: row.book_id, paragraph: row.paragraph, total: row.total, updatedAt: Date.parse(row.updated_at) };
      const local = await getProgress(remote.bookId);
      if (!local || remote.updatedAt > local.updatedAt) await write(`progress:${remote.bookId}`, remote);
      if (!newest || remote.updatedAt > newest.at) newest = { bookId: remote.bookId, at: remote.updatedAt };
    }
    const last = await getLastRead();
    if (newest && (!last || newest.at > last.updatedAt)) await write('lastRead', { bookId: newest.bookId });
  } catch {
    /* ignore */
  }
}
export async function getProgress(bookId: string): Promise<Progress | null> {
  const p = await read<Progress | null>(`progress:${bookId}`, null as never);
  return p && typeof p.paragraph === 'number' ? p : null;
}
export async function getLastRead(): Promise<Progress | null> {
  const last = await read<{ bookId?: string }>('lastRead', {});
  return last.bookId ? getProgress(last.bookId) : null;
}
