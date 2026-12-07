// Your Notebook: reflections and summaries you chose to keep. Saved on the phone straight away and
// to your account (journal_entries, private to you by RLS) when online.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { byId } from '@/data/philosophers';
import { newId } from '@/lib/chat';
import { supabase } from '@/lib/supabase';

export type NoteKind = 'reflection' | 'saved_answer' | 'note';
export type Note = { id: string; kind: NoteKind; title: string; body: string; source: Record<string, unknown>; createdAt: number };

const KEY = 'notebook';
const listeners = new Set<() => void>();

export async function listNotes(): Promise<Note[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Note[]) : [];
  } catch {
    return [];
  }
}

/** Saves once per source (saving the same session again updates the entry). */
export async function saveToNotebook(n: Omit<Note, 'id' | 'createdAt'> & { sourceKey: string }): Promise<void> {
  const notes = await listNotes();
  const existing = notes.find((x) => x.source.key === n.sourceKey);
  const note: Note = { id: existing?.id ?? newId(), kind: n.kind, title: n.title, body: n.body, source: { ...n.source, key: n.sourceKey }, createdAt: existing?.createdAt ?? Date.now() };
  const next = [note, ...notes.filter((x) => x.id !== note.id)];
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next.slice(0, 500)));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
  try {
    const { data } = await supabase.auth.getUser();
    if (data.user && existing) {
      await supabase.from('journal_entries').update({ title: n.title, body: n.body }).eq('user_id', data.user.id).eq('source->>key', n.sourceKey);
    } else if (data.user) {
      await supabase.from('journal_entries').insert({ user_id: data.user.id, kind: n.kind, title: n.title, body: n.body, source: note.source });
    }
  } catch {
    /* kept on the phone */
  }
}

export async function deleteNote(id: string) {
  const notes = await listNotes();
  const gone = notes.find((x) => x.id === id);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(notes.filter((x) => x.id !== id)));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
  // Deleting must also remove the copy kept in the account.
  if (!gone?.source.key) return;
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id;
    if (uid) await supabase.from('journal_entries').delete().eq('user_id', uid).eq('source->>key', String(gone.source.key));
  } catch {
    /* offline */
  }
}

export function useNotes(): Note[] {
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => listNotes().then((n) => alive && setNotes(n));
    load();
    listeners.add(load);
    return () => {
      alive = false;
      listeners.delete(load);
    };
  }, []);
  return notes;
}

export async function isSaved(sourceKey: string) {
  return (await listNotes()).some((x) => x.source.key === sourceKey);
}

/**
 * Start a fresh chat with a philosopher: the current conversation is first kept in the Notebook
 * (so nothing is lost), then cleared.
 */
export async function archiveChat(thread: string, philosopherName: string, title?: string) {
  const { loadConversation, parseThread, saveConversation } = await import('@/lib/chat');
  // `thread` is the philosopher id, or a book chat's thread id ("marcus-aurelius@meditations").
  const { philosopherId } = parseThread(thread);
  const messages = await loadConversation(thread);
  if (messages.length) {
    const date = new Date(messages[0].createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
    const short = byId(philosopherId)?.short ?? philosopherName;
    await saveToNotebook({
      kind: 'note',
      title: `${title || `Chat with ${philosopherName}`} · ${date}`,
      body: messages.map((m) => `${m.role === 'user' ? 'You' : short}: ${m.text}`).join('\n\n'),
      source: { type: 'Chat', philosopherId },
      sourceKey: `chat:${thread}:${messages[0].createdAt}`,
    });
  }
  await saveConversation(thread, []);
}
