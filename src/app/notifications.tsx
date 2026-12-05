// Notifications — Home bell and Settings → Notifications. Matches Figma "Notifications" (58:100611):
// today's updates, then what you want to be reminded about.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Note, Row, Section, SettingsScreen } from '@/components/settings';
import { Toggle } from '@/components/toggle';
import { Portrait } from '@/components/ui';
import { getDailyPassage } from '@/data/daily';
import { byId } from '@/data/philosophers';
import { GROUP_DAILY_REPLIES, LIMITS_ON, repliesUsedToday } from '@/lib/groups';
import { updateProfile, useProfile } from '@/lib/profile';
import { colors, fonts } from '@/theme/tokens';

export default function Notifications() {
  const p = useProfile();
  const [used, setUsed] = useState(0);
  const daily = getDailyPassage();
  const author = daily ? byId(daily.authorId) : undefined;
  useFocusEffect(
    useCallback(() => {
      repliesUsedToday().then(setUsed);
    }, []),
  );
  const set = (key: keyof typeof p.notify) => (v: boolean) => updateProfile({ notify: { ...p.notify, [key]: v } });

  return (
    <SettingsScreen title="Notifications">
      <Text style={s.title}>TODAY</Text>
      {daily && author && (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/reader/[id]', params: { id: daily.bookId, at: String(daily.paragraph), mark: '1' } })} style={s.item}>
          <Portrait source={author.portrait} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={s.itemTitle}>Your daily passage from {author.short} is ready</Text>
            <Text style={s.itemText} numberOfLines={2}>“{daily.quote}”</Text>
          </View>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" onPress={() => router.push('/philosophers')} style={s.item}>
        <View style={s.dot}>
          {/* A small table of people, so the circle isn't empty. */}
          <Svg width={22} height={22} viewBox="0 0 22 22">
            <Circle cx={11} cy={7} r={3} stroke="#D6AA5A" strokeWidth={1.4} fill="none" />
            <Circle cx={4.5} cy={9} r={2.2} stroke="#D6AA5A" strokeWidth={1.2} fill="none" />
            <Circle cx={17.5} cy={9} r={2.2} stroke="#D6AA5A" strokeWidth={1.2} fill="none" />
            <Path d="M5.5 18c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6M1 16.5c.3-1.8 1.5-3 3.3-3.2M21 16.5c-.3-1.8-1.5-3-3.3-3.2" stroke="#D6AA5A" strokeWidth={1.3} fill="none" strokeLinecap="round" />
          </Svg>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.itemTitle}>{LIMITS_ON ? `Group chats: ${Math.max(0, GROUP_DAILY_REPLIES - used)} of ${GROUP_DAILY_REPLIES} replies left today` : 'Group chats: no daily limit right now'}</Text>
          <Text style={s.itemText}>Invite a few philosophers to one table — it’s free.</Text>
        </View>
      </Pressable>

      <Section title="Reading">
        <Row label="Daily passage" sub="One passage each morning at 08:00" right={<Toggle value={p.notify.dailyPassage} onChange={set('dailyPassage')} label="Daily passage" />} />
        <Row label="Reading reminders" sub="A gentle nudge to continue your book" last right={<Toggle value={p.notify.readingReminders} onChange={set('readingReminders')} label="Reading reminders" />} />
      </Section>
      <Section title="Conversations">
        <Row label="Replies" sub="When a philosopher answers" last right={<Toggle value={p.notify.replies} onChange={set('replies')} label="Replies" />} />
      </Section>
      <Section title="Discover">
        <Row label="New philosophers & books" last right={<Toggle value={p.notify.newBooks} onChange={set('newBooks')} label="New philosophers and books" />} />
      </Section>
      <Note>We never send streaks, guilt or “you’re missing out” messages. Reminders reach your phone once the app is installed from Google Play.</Note>
    </SettingsScreen>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: '#9C9C9C', marginLeft: 26, marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 22, marginBottom: 10, padding: 14, borderRadius: 14, backgroundColor: '#1C1C1C' },
  dot: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(214,170,90,0.18)', borderWidth: 1, borderColor: 'rgba(214,170,90,0.5)', alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 14, color: '#fff' },
  itemText: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18, color: colors.textMuted, marginTop: 3 },
});
