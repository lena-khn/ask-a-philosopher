// Building blocks for the Settings screens (Figma "Profile & Settings — Android").
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { HeaderBar } from '@/components/figma';
import { DotGrid } from '@/components/ui';
import { colors, fonts } from '@/theme/tokens';

export type IconName =
  | 'star' | 'user' | 'mail' | 'moon' | 'globe' | 'eye' | 'bell' | 'book' | 'lock' | 'brain'
  | 'download' | 'help' | 'doc' | 'shield' | 'heart';

export function RowIcon({ name, color = '#C5C5C5' }: { name: IconName; color?: string }) {
  const p = { stroke: color, strokeWidth: 1.2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={15} height={15} viewBox="0 0 16 16">
      {name === 'star' && <Path d="M8 1.8l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.2l-3.7 2.1.8-4.2L2 6.2l4.2-.5z" {...p} stroke={colors.gold} />}
      {name === 'user' && (<><Circle cx={8} cy={5.5} r={2.8} {...p} /><Path d="M2.8 14c.7-2.8 2.8-4.3 5.2-4.3s4.5 1.5 5.2 4.3" {...p} /></>)}
      {name === 'mail' && (<><Rect x={2} y={3.5} width={12} height={9} rx={1.5} {...p} /><Path d="M2.5 4.5L8 8.7l5.5-4.2" {...p} /></>)}
      {name === 'moon' && <Path d="M12.8 9.6A5.4 5.4 0 016.4 3.2a5.4 5.4 0 106.4 6.4z" {...p} />}
      {name === 'globe' && (<><Circle cx={8} cy={8} r={6} {...p} /><Path d="M2 8h12M8 2c1.8 1.7 2.6 3.7 2.6 6S9.8 12.3 8 14C6.2 12.3 5.4 10.3 5.4 8S6.2 3.7 8 2z" {...p} /></>)}
      {name === 'eye' && (<><Path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" {...p} /><Circle cx={8} cy={8} r={2} {...p} /></>)}
      {name === 'bell' && <Path d="M4 10.6V7a4 4 0 018 0v3.6l1.2 1.2H2.8L4 10.6zM6.6 14h2.8" {...p} />}
      {name === 'book' && <Path d="M8 4.2C6.6 3.2 4.8 2.9 2.5 3v9.2c2.3-.1 4.1.2 5.5 1.2 1.4-1 3.2-1.3 5.5-1.2V3c-2.3-.1-4.1.2-5.5 1.2zM8 4.2v9.2" {...p} />}
      {name === 'lock' && (<><Rect x={3} y={7} width={10} height={7} rx={1.5} {...p} /><Path d="M5.3 7V5.2a2.7 2.7 0 015.4 0V7" {...p} /></>)}
      {name === 'brain' && <Path d="M8 3.2C5.5 3.2 3.6 5 3.6 7.3c0 1.3.6 2.4 1.6 3.2V13h5.6v-2.5c1-.8 1.6-1.9 1.6-3.2 0-2.3-1.9-4.1-4.4-4.1zM6.2 13.8h3.6" {...p} />}
      {name === 'download' && <Path d="M8 2.5v8M4.8 7.5L8 10.7l3.2-3.2M3 13.5h10" {...p} />}
      {name === 'help' && (<><Circle cx={8} cy={8} r={6} {...p} /><Path d="M6.4 6.3a1.7 1.7 0 113.1 1c-.7.5-1.5.9-1.5 1.8M8 11.4v.1" {...p} /></>)}
      {name === 'doc' && <Path d="M4 1.8h5.5L12.5 5v9.2H4zM9.3 2v3.2h3" {...p} />}
      {name === 'shield' && <Path d="M8 1.8l5 2v4c0 3.2-2.2 5.4-5 6.4-2.8-1-5-3.2-5-6.4v-4z" {...p} />}
      {name === 'heart' && <Path d="M8 13.8s-5.8-3.5-5.8-7.5A3 3 0 018 4.6a3 3 0 015.8 1.7c0 4-5.8 7.5-5.8 7.5z" {...p} />}
    </Svg>
  );
}

export function SettingsScreen({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 48 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <HeaderBar title={title} right={right} />
        <View style={{ height: 18 }} />
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 18 }}>
      {title ? <Text style={s.sectionTitle}>{title.toUpperCase()}</Text> : null}
      <View style={s.group}>{children}</View>
    </View>
  );
}

export function Row({
  icon, label, sub, value, onPress, href, danger, last, right,
}: {
  icon?: IconName; label: string; sub?: string; value?: string; onPress?: () => void; href?: string; danger?: boolean; last?: boolean; right?: ReactNode;
}) {
  const press = onPress ?? (href ? () => router.push(href as never) : undefined);
  return (
    <Pressable accessibilityRole={press ? 'button' : undefined} onPress={press} style={({ pressed }) => [s.row, !last && s.rowBorder, pressed && press && { backgroundColor: '#222' }]}>
      {icon && <RowIcon name={icon} color={danger ? colors.dangerText : '#C5C5C5'} />}
      <View style={{ flex: 1 }}>
        <Text style={[s.rowLabel, danger && { color: colors.dangerText }]}>{label}</Text>
        {sub ? <Text style={s.rowSub}>{sub}</Text> : null}
      </View>
      {value ? <Text style={[s.rowValue, value.startsWith('Free') && { color: colors.gold }]}>{value}</Text> : null}
      {right}
      {press && !right && !danger ? <Text style={s.chev}>›</Text> : null}
    </Pressable>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <Text style={s.note}>{children}</Text>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  sectionTitle: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: '#9C9C9C', marginLeft: 26, marginBottom: 8 },
  group: { marginHorizontal: 22, backgroundColor: '#1C1C1C', borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#2A2A2A' },
  rowLabel: { fontFamily: fonts.medium, fontSize: 14, color: '#fff' },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, color: '#9C9C9C', marginTop: 2 },
  rowValue: { fontFamily: fonts.regular, fontSize: 12.5, color: '#9C9C9C' },
  chev: { fontFamily: fonts.medium, fontSize: 18, color: '#6A6A6A' },
  note: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: '#8C8C8C', marginHorizontal: 26, marginTop: 10 },
});
