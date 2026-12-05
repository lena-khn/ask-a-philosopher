// "Your data": export everything, or delete it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Share } from 'react-native';

import { clearMyDeviceData, isPersonal } from '@/lib/device-data';
import { removeAvatar, resetProfileCache } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

/** Collects your data (account rows + everything on this phone) and lets you save or share it. */
export async function exportMyData() {
  const out: Record<string, unknown> = { exportedAt: new Date().toISOString() };
  try {
    const { data } = await supabase.auth.getUser();
    out.account = { email: data.user?.email, profile: data.user?.user_metadata };
    for (const table of ['profiles', 'reading_progress', 'highlights', 'journal_entries', 'memories'] as const) {
      const { data: rows } = await supabase.from(table).select('*');
      out[table] = rows ?? [];
    }
  } catch {
    out.note = 'Offline: only data on this phone was exported.';
  }
  try {
    // Your own data only: never the login token or anyone else's data on this phone.
    const keys = (await AsyncStorage.getAllKeys()).filter(isPersonal);
    const pairs = await AsyncStorage.multiGet(keys);
    out.onThisPhone = Object.fromEntries(pairs.map(([k, v]) => [k, v ? safeParse(v) : null]));
  } catch {
    /* ignore */
  }
  const json = JSON.stringify(out, null, 2);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ask-a-philosopher-data.json';
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  await Share.share({ title: 'Ask a Philosopher — your data', message: json });
}

function safeParse(v: string) {
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

/**
 * Deletes your notes, highlights, reading progress, memories and chats, then signs you out.
 * Removing the sign-in itself needs the server (see build-plan.md); the app records the request.
 */
export async function deleteMyData() {
  try {
    const { data } = await supabase.auth.getUser();
    const uid = data.user?.id;
    if (uid) {
      for (const table of ['journal_entries', 'highlights', 'reading_progress', 'memories', 'user_data'] as const) {
        await supabase.from(table).delete().eq('user_id', uid);
      }
      await removeAvatar();
      await supabase.auth.updateUser({ data: { deletion_requested_at: new Date().toISOString(), bio: '', favourites: [], schools: [] } });
    }
  } catch {
    /* continue: local data is still removed */
  }
  try {
    await clearMyDeviceData();
  } catch {
    /* ignore */
  }
  resetProfileCache();
  await supabase.auth.signOut();
}
