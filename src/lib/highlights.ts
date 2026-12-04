// Highlights (text ranges inside a paragraph, synced to the account) and bookmarks (on this phone for now).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';

export const HIGHLIGHT_COLORS = ['#D6AA5A', '#C95D55', '#78BE82', '#5B8DEF', '#B38BE0'] as const;

/** `start`/`end` are character offsets inside the paragraph text. */
export type Highlight = { id: string; bookId: string; paragraph: number; start: number; end: number; quote: string; color: string; createdAt: number };
export type Bookmark = { bookId: string; paragraph: number; createdAt: number };

const HL_KEY = 'highlights';
const BM_KEY = 'bookmarks';

async function readList<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}
async function writeList(key: string, list: unknown[]) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export async function getHighlights(): Promise<Highlight[]> {
  // Older highlights covered a whole paragraph and had no range.
  return (await readList<Highlight>(HL_KEY)).map((h) => ({ ...h, start: h.start ?? 0, end: h.end ?? h.quote.length }));
}
export const getBookmarks = () => readList<Bookmark>(BM_KEY);

async function userId() {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Highlight a range in a colour. If the range is exactly an existing highlight, it is recoloured;
 * highlights that overlap the new range are merged into it.
 */
export async function addHighlight(bookId: string, paragraph: number, start: number, end: number, quote: string, color: string): Promise<Highlight[]> {
  const list = await getHighlights();
  const same = list.find((h) => h.bookId === bookId && h.paragraph === paragraph && h.start === start && h.end === end);
  if (same) {
    const next = list.map((h) => (h === same ? { ...h, color } : h));
    await writeList(HL_KEY, next);
    return next;
  }
  const overlapping = list.filter((h) => h.bookId === bookId && h.paragraph === paragraph && h.start < end && h.end > start);
  const kept = list.filter((h) => !overlapping.includes(h));
  const h: Highlight = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, bookId, paragraph, start, end, quote, color, createdAt: Date.now() };
  const next = [h, ...kept];
  await writeList(HL_KEY, next);
  const uid = await userId();
  if (uid) {
    try {
      for (const o of overlapping) await supabase.from('highlights').delete().eq('book_id', bookId).eq('paragraph', paragraph).eq('start_offset', o.start);
      await supabase.from('highlights').insert({ user_id: uid, book_id: bookId, paragraph, start_offset: start, end_offset: end, quote: quote.slice(0, 4000) });
    } catch {
      /* offline — kept on the phone */
    }
  }
  return next;
}

export async function removeHighlight(id: string): Promise<Highlight[]> {
  const list = await getHighlights();
  const h = list.find((x) => x.id === id);
  const next = list.filter((x) => x.id !== id);
  await writeList(HL_KEY, next);
  if (h && (await userId())) {
    try {
      await supabase.from('highlights').delete().eq('book_id', h.bookId).eq('paragraph', h.paragraph).eq('start_offset', h.start);
    } catch {
      /* ignore */
    }
  }
  return next;
}

export async function toggleBookmark(bookId: string, paragraph: number): Promise<Bookmark[]> {
  const list = await getBookmarks();
  const has = list.some((b) => b.bookId === bookId && b.paragraph === paragraph);
  const next = has ? list.filter((b) => !(b.bookId === bookId && b.paragraph === paragraph)) : [{ bookId, paragraph, createdAt: Date.now() }, ...list];
  await writeList(BM_KEY, next);
  return next;
}

export function timeAgo(ts: number) {
  const d = Math.floor((Date.now() - ts) / 86_400_000);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`;
}
