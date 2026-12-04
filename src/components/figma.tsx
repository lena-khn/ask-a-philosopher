// Building blocks measured from the Figma file (Library, Reader, Auth, Profile, Chats).
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, fonts } from '@/theme/tokens';

// ───────── Header: 34px back circle (#1E1E1E) · centred title · 27px icon circle ─────────
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function BackCircle({ onPress = goBack, color = '#1E1E1E', iconColor = '#fff' }: { onPress?: () => void; color?: string; iconColor?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onPress} hitSlop={7} style={[s.back, { backgroundColor: color }]}>
      <Svg width={18} height={18} viewBox="0 0 12 12">
        <Path d="M7.5 2L3.5 6l4 4" stroke={iconColor} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Pressable>
  );
}

export function SmallIconCircle({ label, onPress, children, color = '#1E1E1E', size = 40 }: { label: string; onPress?: () => void; children: ReactNode; color?: string; size?: number }) {
  // The icons were drawn for a 27dp circle; scale them so they stay in proportion at any size.
  const scale = Math.max(1, size / 24);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={Math.max(4, (48 - size) / 2)}
      style={[s.iconCircle, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}>
      <View style={{ transform: [{ scale }] }}>{children}</View>
    </Pressable>
  );
}

/** Header row: back circle on the left, title centred (never under the buttons), optional right button. */
export function HeaderBar({ title, titleStyle, right, onBack, back = true, tint }: { title?: string; titleStyle?: object; right?: ReactNode; onBack?: () => void; back?: boolean; tint?: { circle: string; icon: string; text: string } }) {
  return (
    <View style={s.header}>
      <View style={s.headerSide}>{back ? <BackCircle onPress={onBack} color={tint?.circle} iconColor={tint?.icon} /> : null}</View>
      <Text style={[s.headerTitle, tint && { color: tint.text }, titleStyle]} numberOfLines={1}>{title}</Text>
      <View style={[s.headerSide, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function SparkleIcon({ color = '#E6E6E6' }: { color?: string }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 12 12">
      <Path d="M6 1.2l1.1 3.1 3.1 1.1-3.1 1.1L6 9.6 4.9 6.5 1.8 5.4l3.1-1.1z" stroke={color} strokeWidth={0.9} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

// ───────── Buttons ─────────
/** 338×52, radius 26, primary gradient #F5EDDF → #F4F4F4 → #B8CFE1. */
export function GradientButton({ label, onPress, style, disabled }: { label: string; onPress?: () => void; style?: ViewStyle; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} onPress={disabled ? undefined : onPress} style={({ pressed }) => [{ opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}>
      <LinearGradient colors={colors.primaryGradient} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.bigBtn}>
        <Text style={s.bigBtnText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function DarkButton({ label, onPress, style, glass }: { label: string; onPress?: () => void; style?: ViewStyle; glass?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.bigBtn, glass ? s.glass : s.dark, pressed && { opacity: 0.85 }, style]}>
      <Text style={[s.bigBtnText, { color: glass ? '#fff' : '#E5E5E5', fontFamily: glass ? fonts.semibold : fonts.medium }]}>{label}</Text>
    </Pressable>
  );
}

// ───────── Chips (23 or 34 high, radius 43) ─────────
export function Chip({ label, selected, onPress, size = 'sm' }: { label: string; selected?: boolean; onPress?: () => void; size?: 'sm' | 'md' }) {
  const md = size === 'md';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={md ? 7 : 12}
      style={[s.chip, { height: md ? 34 : 23, paddingHorizontal: md ? 17 : 12, backgroundColor: selected ? '#EBEBEB' : '#131313' }]}>
      <Text style={{ fontFamily: fonts.regular, fontSize: md ? 13.5 : 10, color: selected ? '#0E0E0E' : '#fff' }}>{label}</Text>
    </Pressable>
  );
}

export type CoverTone = 'ink' | 'oxblood' | 'laurel' | 'aegean' | 'plum' | 'ochre';
export const TONE_ORDER: CoverTone[] = ['oxblood', 'aegean', 'laurel', 'ink', 'plum', 'ochre'];

/** Ornament/Greek key — a repeating meander, 13px per unit, drawn to the given width. */
export function GreekKey({ width, color }: { width: number; color: string }) {
  let d = `M0 9.5H${width}`;
  for (let x = 1.5; x < width; x += 13) d += `M${x} 9.5V1.5H${x + 10}V7H${x + 3.5}V4.5H${x + 7}`;
  return (
    <Svg width={width} height={11} viewBox={`0 0 ${width} 11`}>
      <Path d={d} stroke={color} strokeWidth={1} fill="none" />
    </Svg>
  );
}

// Classical paintings (public domain; see image-credits.md) — used for page headers, not covers.
export const PAINTINGS = {
  athens: require('@/assets/art/school-of-athens.jpg'),
  death: require('@/assets/art/death-of-socrates.jpg'),
  aristotle: require('@/assets/art/rembrandt-aristotle.jpg'),
  marcus: require('@/assets/art/marcus-bust.jpg'),
  pericles: require('@/assets/art/pericles.jpg'),
  parnassus: require('@/assets/art/parnassus.jpg'),
  homer: require('@/assets/art/apotheosis-homer.jpg'),
  ceiling: require('@/assets/art/ceiling.jpg'),
  mosaic: require('@/assets/art/mosaic.jpg'),
  diogenes: require('@/assets/art/diogenes.jpg'),
};
export type PaintingKey = keyof typeof PAINTINGS;

// Covers live in their own file.
export { BookCover, shortTitle } from '@/components/book-cover';

export function SearchIcon({ color = 'rgba(255,255,255,0.45)' }: { color?: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14">
      <Circle cx={6} cy={6} r={4.6} stroke={color} strokeWidth={1.3} fill="none" />
      <Path d="M9.6 9.6l3 3" stroke={color} strokeWidth={1.3} strokeLinecap="round" />
    </Svg>
  );
}

const s = StyleSheet.create({
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  iconCircle: { borderWidth: 0.3, borderColor: '#818181', alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, minHeight: 44 },
  headerSide: { width: 76, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: fonts.semibold, fontSize: 18, color: '#fff' },
  bigBtn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  bigBtnText: { fontFamily: fonts.semibold, fontSize: 17, color: '#1E1E1E' },
  dark: { backgroundColor: '#131313', borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)', borderLeftColor: 'rgba(255,255,255,0.25)' },
  glass: { height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  chip: { borderRadius: 43, borderWidth: 1, borderColor: '#313131', alignItems: 'center', justifyContent: 'center' },
});

