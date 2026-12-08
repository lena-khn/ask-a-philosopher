// Settings — matches Figma "Settings" (58:94099). Community rows (blocked & muted, guidelines)
// come with Community in phase 2.
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Row, Section, SettingsScreen } from '@/components/settings';
import { useAuth } from '@/state/auth';
import { exportMyData } from '@/lib/account';
import { usePremium } from '@/lib/premium';
import { shownName, useProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import { colors, fonts } from '@/theme/tokens';

export default function Settings() {
  const { session } = useAuth();
  const p = useProfile();
  const { premium } = usePremium();
  const name = shownName(p.name || session?.user.email?.split('@')[0]);

  return (
    <SettingsScreen title="Settings">
      <Pressable accessibilityRole="button" onPress={() => router.push('/settings/edit-profile')} style={s.card}>
        <Avatar url={p.avatarUrl} name={name} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{name}</Text>
          <Text style={s.email} numberOfLines={1}>{session?.user.email}</Text>
        </View>
        <Text style={s.edit}>Edit</Text>
      </Pressable>

      <Section title="Account">
        <Row icon="star" label="Premium" value={premium ? 'Premium' : 'Free plan'} href="/settings/premium" />
        <Row icon="user" label="Public profile" value={p.showProfile ? 'Visible' : 'Hidden'} href="/settings/privacy" />
        <Row icon="mail" label="Email & password" href="/settings/account" last />
      </Section>

      <Section title="Preferences">
        <Row icon="moon" label="Appearance" value="Dark" href="/settings/appearance" />
        <Row icon="globe" label="Language" value="English" href="/settings/language" />
        <Row icon="eye" label="Accessibility" href="/settings/accessibility" />
        <Row icon="bell" label="Notifications" href="/notifications" />
        <Row icon="book" label="Reading interests" value={p.schools.length ? `${p.schools.length} topics` : 'Add'} href="/settings/edit-profile" last />
      </Section>

      <Section title="Privacy & safety">
        <Row icon="lock" label="Privacy" href="/settings/privacy" />
        <Row icon="brain" label="Philosopher memory" value="Coming soon" href="/settings/memory" />
        <Row icon="heart" label="Favourite philosophers" value={p.favourites.length ? String(p.favourites.length) : 'None'} href="/settings/edit-profile" last />
      </Section>

      <Section title="Your data">
        <Row icon="download" label="Export your data" onPress={exportMyData} />
        <Row label="Delete account" danger href="/settings/delete" last />
      </Section>

      <Section title="Help">
        <Row icon="help" label="Help & support" href="/settings/help" />
        <Row icon="doc" label="Terms of service" href="/settings/terms" />
        <Row icon="shield" label="Privacy policy" href="/settings/privacy-policy" last />
      </Section>

      <Pressable accessibilityRole="button" onPress={() => supabase.auth.signOut()} style={s.logout}>
        <Text style={s.logoutText}>Log out</Text>
      </Pressable>
      <Text style={s.version}>Ask a Philosopher · Version {Constants.expoConfig?.version ?? '1.0'}</Text>
    </SettingsScreen>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 22, padding: 14, borderRadius: 14, backgroundColor: '#1C1C1C' },
  name: { fontFamily: fonts.serif, fontSize: 17, color: '#fff' },
  email: { fontFamily: fonts.regular, fontSize: 12, color: '#9C9C9C', marginTop: 2 },
  edit: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
  logout: { alignSelf: 'center', marginTop: 28, padding: 12 },
  logoutText: { fontFamily: fonts.medium, fontSize: 14.5, color: '#fff' },
  version: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
