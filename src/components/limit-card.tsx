// Figma "Premium · Chat limit reached" (147:180139): shown in a chat when today's free messages are
// used up, or when a free user writes to a Premium philosopher.
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { DarkButton, GradientButton } from '@/components/figma';
import { Portrait } from '@/components/ui';
import { FREE_LIMITS } from '@/lib/premium';
import { colors, fonts } from '@/theme/tokens';

export function LimitCard({ portrait, name, kind }: { portrait: number; name: string; kind: 'limit' | 'premium' }) {
  const title = kind === 'premium' ? `${name} is part of Premium` : `That’s today’s ${FREE_LIMITS.chat} free messages`;
  const body =
    kind === 'premium'
      ? `Your conversation is saved. Try Premium to keep talking with ${name} and every other philosopher.`
      : `Your conversation is saved. ${name} will be here again tomorrow — or keep talking now with Premium.`;
  return (
    <View style={s.card}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Portrait source={portrait} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.body}>{body}</Text>
        </View>
      </View>
      <View style={s.buttons}>
        <DarkButton label="Write in Notebook" onPress={() => router.push('/notebook')} style={{ flex: 1, height: 46 }} />
        <GradientButton label="Try Premium free" onPress={() => router.push('/premium' as never)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 18, backgroundColor: '#1A1A1A', padding: 16, gap: 14 },
  title: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff' },
  body: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18, color: colors.textMuted, marginTop: 3 },
  buttons: { flexDirection: 'row', gap: 10 },
});
