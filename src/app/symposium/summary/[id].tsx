// The Symposium — Summary (Figma 46:65558): a neutral summary, no winner declared.
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { SummaryScreen, roundsMeta } from '@/components/summary-screen';
import { symposiumSummary, useSession, type Symposium } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

export default function SymposiumSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useSession<Symposium>('symposium', id);
  if (!s) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  const minutes = Math.round(((s.endedAt ?? s.updatedAt) - s.createdAt) / 60000);
  return (
    <SummaryScreen
      sessionKey={`symposium:${s.id}`}
      title="Symposium summary"
      art="homer"
      meta={roundsMeta(s.round, minutes)}
      question={s.question}
      sides={s.members}
      summary={s.summary}
      generate={() => symposiumSummary(s)}
      footer={
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace({ pathname: '/symposium', params: { q: s.question, with: s.members.join(',') } } as never)}
          style={{ alignSelf: 'center', marginTop: 18, padding: 8 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: '#fff' }}>Hold it again</Text>
        </Pressable>
      }
    />
  );
}
