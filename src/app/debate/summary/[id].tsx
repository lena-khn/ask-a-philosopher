// Debate me — summary (same layout as Figma "Symposium — Summary", 46:65558).
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { SummaryScreen, roundsMeta } from '@/components/summary-screen';
import { debateSummary, useSession, type DebateSession } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

export default function DebateSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useSession<DebateSession>('debate', id);
  if (!s) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  const rounds = Math.max(1, s.turns.filter((t) => t.role === 'assistant').length);
  const minutes = Math.round(((s.turns.at(-1)?.at ?? s.createdAt) - s.createdAt) / 60000);
  return (
    <SummaryScreen
      sessionKey={`debate:${s.id}`}
      title="Debate summary"
      art="athens"
      meta={roundsMeta(rounds, minutes)}
      question={s.question}
      sides={['you', s.philosopherId]}
      summary={s.summary}
      generate={() => debateSummary(s)}
      footer={
        <Pressable accessibilityRole="button" onPress={() => router.replace({ pathname: '/philosopher/[id]', params: { id: s.philosopherId, start: 'debate' } })} style={{ alignSelf: 'center', marginTop: 18, padding: 8 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: '#fff' }}>Debate again</Text>
        </Pressable>
      }
    />
  );
}
