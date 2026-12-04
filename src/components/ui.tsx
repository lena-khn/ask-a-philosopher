import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View, type TextProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Pattern, Rect, Path } from 'react-native-svg';

import { colors, HIT, radius, space, type } from '@/theme/tokens';

type Variant = keyof typeof type;

/** Text using the app's type scale. */
export function T({ v = 'body', style, ...rest }: TextProps & { v?: Variant }) {
  return <Text {...rest} style={[type[v], style]} />;
}

/** The 2px dot grid (16px pitch) behind every dark screen. */
export function DotGrid() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        <Pattern id="dots" width={16} height={16} patternUnits="userSpaceOnUse">
          <Circle cx={8} cy={8} r={1} fill={colors.dotGrid} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#dots)" />
    </Svg>
  );
}

/** Dark screen with dot grid; scrolls by default and leaves room for the floating tab bar. */
export function Screen({ children, scroll = true, tabBar = true, style }: { children: ReactNode; scroll?: boolean; tabBar?: boolean; style?: ViewStyle }) {
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: Math.max(insets.top, 24) + 16, paddingBottom: (tabBar ? 110 : 32) + insets.bottom };
  return (
    <View style={s.screen}>
      <DotGrid />
      {scroll ? (
        <ScrollView contentContainerStyle={[s.content, pad, style]} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[s.content, pad, { flex: 1 }, style]}>{children}</View>
      )}
    </View>
  );
}

export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  return <T v="eyebrow" style={color ? { color } : undefined}>{children}</T>;
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({ label, onPress, kind = 'primary', style }: { label: string; onPress?: () => void; kind?: 'primary' | 'secondary'; style?: ViewStyle }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.button, kind === 'primary' ? s.primary : s.secondary, pressed && { opacity: 0.85 }, style]}>
      <T v="button" style={kind === 'secondary' ? { color: colors.textPrimary } : undefined}>{label}</T>
    </Pressable>
  );
}

/** Round icon button with a 48dp hit area. */
export function IconButton({ onPress, children, label }: { onPress?: () => void; children: ReactNode; label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={(HIT - 34) / 2} style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.7 }]}>
      {children}
    </Pressable>
  );
}

export function BackIcon({ color = '#fff' }: { color?: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14">
      <Path d="M9 2L4 7l5 5" stroke={color} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Portrait({ source, size }: { source: number; size: number }) {
  return <Image source={source} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" />;
}

/** A row of overlapping portraits. */
export function PortraitStack({ sources, size }: { sources: number[]; size: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {sources.map((src, i) => (
        <View key={i} style={{ marginLeft: i ? -size * 0.3 : 0, zIndex: sources.length - i }}>
          <Portrait source={src} size={size} />
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: space.gutter },
  card: { backgroundColor: colors.surfaceCard, borderRadius: radius.card, padding: 16 },
  button: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primary: { backgroundColor: colors.accentLight },
  secondary: { backgroundColor: colors.surfacePressed, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  iconBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfacePressed, alignItems: 'center', justifyContent: 'center' },
});
