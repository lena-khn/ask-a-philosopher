// Edit profile — matches Figma "Edit profile" (58:97393): name, bio, favourite philosophers and schools.
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { SettingsScreen } from '@/components/settings';
import { Portrait } from '@/components/ui';
import { PHILOSOPHERS, SCHOOL, byId } from '@/data/philosophers';
import { changeAvatar, removeAvatar, toggleFavourite, updateProfile, useProfile } from '@/lib/profile';
import { colors, fonts } from '@/theme/tokens';

const SCHOOLS = [...new Set(Object.values(SCHOOL))].sort();
const BIO_MAX = 160;

export default function EditProfile() {
  const p = useProfile();
  const [name, setName] = useState<string | null>(null);
  const [bio, setBio] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [photoNote, setPhotoNote] = useState('');
  const [busy, setBusy] = useState(false);

  async function pickPhoto() {
    setBusy(true);
    setPhotoNote('');
    const r = await changeAvatar();
    setBusy(false);
    if (r && !r.ok) setPhotoNote(`Your photo wasn’t saved. ${r.reason}`);
  }
  const nameV = name ?? p.name;
  const bioV = bio ?? p.bio;

  async function save() {
    await updateProfile({ name: nameV.trim() || p.name, bio: bioV.trim() });
    setSaved(true);
    setTimeout(() => router.back(), 400);
  }

  return (
    <SettingsScreen
      title="Edit profile"
      right={
        <Pressable accessibilityRole="button" onPress={save} hitSlop={8} style={s.save}>
          <Text style={s.saveText}>{saved ? 'Saved' : 'Save'}</Text>
        </Pressable>
      }>
      <View style={{ alignItems: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" onPress={pickPhoto} disabled={busy}>
          <Avatar url={p.avatarUrl} name={nameV} size={88} />
          <View style={s.camera}>
            <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M1.5 4h2l1-1.5h3L8.5 4h2v5.5h-9V4z" stroke="#1E1E1E" strokeWidth={1.1} fill="none" strokeLinejoin="round" /><Path d="M6 8.2a1.6 1.6 0 100-3.2 1.6 1.6 0 000 3.2z" stroke="#1E1E1E" strokeWidth={1.1} fill="none" /></Svg>
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 10 }}>
          <Text style={s.link} onPress={busy ? undefined : pickPhoto}>{busy ? 'Uploading…' : p.avatarUrl ? 'Change photo' : 'Add photo'}</Text>
          {!!p.avatarUrl && !busy && <Text style={[s.link, { color: colors.textSecondary }]} onPress={removeAvatar}>Remove</Text>}
        </View>
        {!!photoNote && <Text style={s.photoNote}>{photoNote}</Text>}
      </View>

      <Text style={s.label}>Display name</Text>
      <TextInput value={nameV} onChangeText={setName} maxLength={40} accessibilityLabel="Display name" style={s.input} placeholderTextColor="rgba(255,255,255,0.3)" placeholder="Your name" />

      <Text style={s.label}>Bio</Text>
      <View style={s.bioBox}>
        <TextInput
          value={bioV}
          onChangeText={(t) => setBio(t.slice(0, BIO_MAX))}
          multiline
          accessibilityLabel="Bio"
          placeholder="A line that guides you…"
          placeholderTextColor="rgba(255,255,255,0.3)"
          style={s.bio}
        />
        <Text style={s.counter}>{bioV.length}/{BIO_MAX}</Text>
      </View>

      <View style={s.rowBetween}>
        <Text style={s.h}>Favourite philosophers</Text>
        <Text style={s.link} onPress={() => setPicking((v) => !v)}>{picking ? 'Done' : 'Edit'}</Text>
      </View>
      <View style={s.favs}>
        {p.favourites.map((id) => {
          const ph = byId(id);
          return ph ? (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Open ${ph.name}`} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id } })} style={s.fav}>
              <Portrait source={ph.portrait} size={44} />
              <Text style={s.favName} numberOfLines={1}>{ph.short}</Text>
            </Pressable>
          ) : null;
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="Add favourite philosophers" onPress={() => setPicking(true)} style={s.fav}>
          <View style={s.add}><Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M7 2v10M2 7h10" stroke="#E6E6E6" strokeWidth={1.4} strokeLinecap="round" /></Svg></View>
          <Text style={s.favName}>Add</Text>
        </Pressable>
      </View>
      {picking && (
        <View style={s.picker}>
          {PHILOSOPHERS.map((ph) => {
            const on = p.favourites.includes(ph.id);
            return (
              <Pressable key={ph.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleFavourite(ph.id)} style={[s.pick, on && s.pickOn]}>
                <Portrait source={ph.portrait} size={22} />
                <Text style={[s.pickText, on && { color: '#0E0E0E' }]}>{ph.short}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <Text style={[s.h, { marginLeft: 22, marginTop: 24 }]}>Favourite schools</Text>
      <View style={s.chips}>
        {SCHOOLS.map((sc) => {
          const on = p.schools.includes(sc);
          return (
            <Pressable
              key={sc}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => updateProfile({ schools: on ? p.schools.filter((x) => x !== sc) : [...p.schools, sc] })}
              style={[s.chip, on && s.chipOn]}>
              <Text style={[s.chipText, on && { color: '#0E0E0E' }]}>{sc}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.note}>Your Discover feed and suggestions use these. Change them any time.</Text>
    </SettingsScreen>
  );
}

const input = { color: '#fff', fontFamily: fonts.medium, fontSize: 14.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) };
const s = StyleSheet.create({
  save: { height: 26, paddingHorizontal: 14, borderRadius: 13, backgroundColor: '#EDEDED', justifyContent: 'center' },
  saveText: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#0E0E0E' },
  camera: { position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: '#D6AA5A', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#0E0E0E' },
  photoNote: { fontFamily: fonts.regular, fontSize: 12, color: '#8C8C8C', marginTop: 8 },
  label: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.textSecondary, marginLeft: 22, marginTop: 20, marginBottom: 8 },
  input: { ...input, marginHorizontal: 22, height: 46, borderRadius: 23, backgroundColor: '#1C1C1C', paddingHorizontal: 18 },
  bioBox: { marginHorizontal: 22, borderRadius: 16, backgroundColor: '#1C1C1C', padding: 14 },
  bio: { ...input, minHeight: 60, textAlignVertical: 'top' },
  counter: { fontFamily: fonts.regular, fontSize: 12, color: '#8C8C8C', alignSelf: 'flex-end' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 22, marginTop: 24 },
  h: { fontFamily: fonts.semibold, fontSize: 15, color: '#fff' },
  link: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff', padding: 6 },
  favs: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginHorizontal: 22, marginTop: 10 },
  fav: { alignItems: 'center', width: 52 },
  favName: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 5 },
  add: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#3C3C3C', alignItems: 'center', justifyContent: 'center' },
  picker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 22, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: '#161616', borderWidth: 1, borderColor: '#262626' },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 10, height: 30, borderRadius: 15, backgroundColor: '#131313', borderWidth: 1, borderColor: '#313131' },
  pickOn: { backgroundColor: '#EDEDED', borderColor: '#EDEDED' },
  pickText: { fontFamily: fonts.medium, fontSize: 12.5, color: '#E5E5E5' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: 22, marginTop: 10 },
  chip: { height: 30, paddingHorizontal: 13, borderRadius: 15, borderWidth: 1, borderColor: '#313131', backgroundColor: '#131313', justifyContent: 'center' },
  chipOn: { backgroundColor: '#EDEDED', borderColor: '#EDEDED' },
  chipText: { fontFamily: fonts.regular, fontSize: 13, color: '#fff' },
  note: { fontFamily: fonts.regular, fontSize: 12, color: '#8C8C8C', marginHorizontal: 22, marginTop: 12 },
});
