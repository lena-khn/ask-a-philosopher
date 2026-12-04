// Auth screen top: back circle at y=58, serif title (Pochaevsk 27) at y=120, subtitle 13.5 #C5C5C5.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackCircle } from '@/components/figma';
import { DotGrid } from '@/components/ui';
import { colors, fonts } from '@/theme/tokens';

export function AuthHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View>
      <BackCircle onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} />
      <Text style={s.title}>{title}</Text>
      {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

/** Full auth screen: header + form at the top, actions pinned to the bottom (Figma y≈633). */
export function AuthScreen({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={[s.content, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
        <AuthHeader title={title} subtitle={subtitle} />
        <View style={{ marginTop: 52 }}>{children}</View>
        <View style={{ flex: 1, minHeight: 24 }} />
        {footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: 22 },
  title: { fontFamily: fonts.serif, fontSize: 27, lineHeight: 32, color: '#fff', marginTop: 28 },
  subtitle: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.textSecondary, marginTop: 8 },
});
