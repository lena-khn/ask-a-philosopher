// Your profile and preferences. Name lives in the `profiles` table; bio, favourite philosophers,
// favourite schools and privacy choices live in your account's metadata (no extra tables needed),
// with a copy on the phone so screens update instantly and work offline.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type ProfilePrefs = {
  name: string;
  bio: string;
  avatarUrl: string; // public URL of your photo ('' = show your initial)
  favourites: string[]; // philosopher ids
  schools: string[];
  showProfile: boolean;
  showReading: boolean;
  whoCanMessage: 'everyone' | 'following' | 'no-one';
  notify: { dailyPassage: boolean; readingReminders: boolean; newBooks: boolean; replies: boolean };
};

export const DEFAULT_PROFILE: ProfilePrefs = {
  name: '',
  bio: '',
  avatarUrl: '',
  favourites: [],
  schools: [],
  showProfile: true,
  showReading: false,
  whoCanMessage: 'following',
  notify: { dailyPassage: true, readingReminders: false, newBooks: false, replies: true },
};

const KEY = 'profilePrefs';
let current: ProfilePrefs = DEFAULT_PROFILE;
const listeners = new Set<(p: ProfilePrefs) => void>();
let loaded = false;

async function load() {
  if (loaded) return current;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) current = { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  try {
    const { data } = await supabase.auth.getUser();
    const u = data.user;
    if (u) {
      const meta = (u.user_metadata ?? {}) as Partial<ProfilePrefs> & { display_name?: string };
      const { data: row } = await supabase.from('profiles').select('display_name').eq('id', u.id).single();
      current = { ...current, ...meta, name: row?.display_name ?? meta.display_name ?? current.name, notify: { ...current.notify, ...(meta.notify ?? {}) } };
      await AsyncStorage.setItem(KEY, JSON.stringify(current));
    }
  } catch {
    /* offline — keep the phone copy */
  }
  listeners.forEach((l) => l(current));
  return current;
}

/** Save changes: instantly on the phone, then to the account. */
export async function updateProfile(patch: Partial<ProfilePrefs>) {
  current = { ...current, ...patch };
  listeners.forEach((l) => l(current));
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* ignore */
  }
  try {
    const { name, ...meta } = current;
    await supabase.auth.updateUser({ data: { ...meta, display_name: name } });
    if ('name' in patch) {
      const { data } = await supabase.auth.getUser();
      if (data.user) await supabase.from('profiles').update({ display_name: name }).eq('id', data.user.id);
    }
  } catch {
    /* saved on the phone; synced next time */
  }
}

export async function toggleFavourite(id: string) {
  const favs = current.favourites.includes(id) ? current.favourites.filter((f) => f !== id) : [...current.favourites, id];
  await updateProfile({ favourites: favs });
}

/** Path inside the `avatars` bucket, from a public URL we saved earlier. */
const avatarPath = (url: string) => url.split('/object/public/avatars/')[1];

/** Delete an earlier photo file, so old photos don't stay online. */
async function deleteAvatarFile(url: string) {
  const path = url ? avatarPath(url) : undefined;
  if (path) await supabase.storage.from('avatars').remove([decodeURIComponent(path)]);
}

/**
 * Pick a photo, crop it to a centred 512px square JPEG (small, always an accepted format, and without
 * the location data phones put in photos), upload it to the user's own folder and save its address.
 * Returns null when cancelled, otherwise whether it was saved and, if not, why.
 */
export async function changeAvatar(): Promise<null | { ok: true } | { ok: false; reason: string }> {
  try {
    const pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 1 });
    const asset = pick.canceled ? undefined : pick.assets?.[0];
    if (!asset) return null;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { ok: false, reason: 'Please log in again, then try once more.' };

    const full = await ImageManipulator.manipulate(asset.uri).renderAsync();
    const side = Math.min(full.width, full.height);
    const square = await ImageManipulator.manipulate(full)
      .crop({ originX: Math.floor((full.width - side) / 2), originY: Math.floor((full.height - side) / 2), width: side, height: side })
      .resize({ width: 512, height: 512 })
      .renderAsync();
    const jpeg = await square.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

    const bytes = Platform.OS === 'web' ? await (await fetch(jpeg.uri)).arrayBuffer() : await new File(jpeg.uri).arrayBuffer();
    if (bytes.byteLength < 500) return { ok: false, reason: 'The photo could not be read. Please try another one.' };
    const path = `${data.user.id}/avatar-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('avatars').upload(path, bytes, { contentType: 'image/jpeg' });
    if (error) return { ok: false, reason: error.message };

    const old = current.avatarUrl;
    await updateProfile({ avatarUrl: supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl });
    await deleteAvatarFile(old).catch(() => {});
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : 'Something went wrong.' };
  }
}

export async function removeAvatar() {
  const old = current.avatarUrl;
  await updateProfile({ avatarUrl: '' });
  await deleteAvatarFile(old).catch(() => {});
}

/** React hook: the current profile, kept up to date across screens. */
export function useProfile(): ProfilePrefs {
  const [p, setP] = useState(current);
  useEffect(() => {
    listeners.add(setP);
    load().then(setP);
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}

/** The name as shown on screen: "momina" → "Momina". */
export function shownName(name: string | undefined) {
  const n = (name ?? '').trim();
  return n ? n[0].toUpperCase() + n.slice(1) : '';
}

/** Forget the cached profile (after logging out). */
export function resetProfileCache() {
  current = DEFAULT_PROFILE;
  loaded = false;
}
