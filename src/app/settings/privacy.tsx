// Privacy — matches Figma "Privacy" (58:102239).
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Note, Row, Section, SettingsScreen } from '@/components/settings';
import { Toggle } from '@/components/toggle';
import { exportMyData } from '@/lib/account';
import { updateProfile, useProfile } from '@/lib/profile';
import { fonts } from '@/theme/tokens';

const WHO = [
  ['everyone', 'Everyone'],
  ['following', 'People I follow'],
  ['no-one', 'No one'],
] as const;

export default function Privacy() {
  const p = useProfile();
  return (
    <SettingsScreen title="Privacy">
      <Section title="Public profile">
        <Row label="Show my profile to members" sub="Name, bio and favourite philosophers" right={<Toggle value={p.showProfile} onChange={(v) => updateProfile({ showProfile: v })} label="Show my profile to members" />} />
        <Row label="Show reading activity" sub="Books you finish" last right={<Toggle value={p.showReading} onChange={(v) => updateProfile({ showReading: v })} label="Show reading activity" />} />
      </Section>

      <Section title="Messages">
        <View style={s.whoWrap}>
          <Text style={s.whoLabel}>Who can message me</Text>
          <View style={s.seg}>
            {WHO.map(([k, label]) => (
              <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: p.whoCanMessage === k }} onPress={() => updateProfile({ whoCanMessage: k })} style={[s.segBtn, p.whoCanMessage === k && s.segOn]}>
                <Text style={[s.segText, p.whoCanMessage === k && { color: '#0E0E0E' }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Section>
      <Note>Member messages arrive with Community. Your choice is saved now.</Note>

      <Section title="Always private">
        <Row label="Chats with philosophers" value="Private" />
        <Row label="Notebook & highlights" value="Private" />
        <Row label="Mentor reflections" value="Private" last />
      </Section>

      <Section title="Your data">
        <Row label="Export your data" value="JSON" onPress={exportMyData} />
        <Row label="Delete account" danger href="/settings/delete" last />
      </Section>
    </SettingsScreen>
  );
}

const s = StyleSheet.create({
  whoWrap: { padding: 14, gap: 10 },
  whoLabel: { fontFamily: fonts.medium, fontSize: 14, color: '#fff' },
  seg: { flexDirection: 'row', backgroundColor: '#131313', borderRadius: 18, padding: 3, gap: 3 },
  segBtn: { flex: 1, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#EDEDED' },
  segText: { fontFamily: fonts.medium, fontSize: 12.5, color: '#C5C5C5' },
});
