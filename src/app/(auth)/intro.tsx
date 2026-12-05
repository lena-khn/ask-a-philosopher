// Intro — the first page a signed-out visitor sees: one full-screen painting with a big headline
// that says what the app is, and a round arrow that moves on to the welcome slides.
// The shading is drawn by the app over the painting (not baked into the image).
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { fonts } from '@/theme/tokens';

const POINTS = ['30 great thinkers', 'Their own books', 'Real conversations'];

export default function Intro() {
  const insets = useSafeAreaInsets();

  return (
    <View style={s.screen}>
      {/* Caspar David Friedrich, Wanderer above the Sea of Fog (c. 1817) — public domain. */}
      <Image source={require('@/assets/art/wanderer.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ left: '47%', top: '50%' }} />
      <LinearGradient colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)']} locations={[0, 0.55, 1]} style={[s.shade, { top: 0, height: '52%' }]} />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)', '#000']} locations={[0, 0.55, 1]} style={[s.shade, { bottom: 0, height: '34%' }]} />

      <View style={[s.head, { paddingTop: insets.top + 22 }]}>
        <Text style={s.kicker}>Ask a Philosopher</Text>
        <Text style={s.title} accessibilityRole="header">
          Think with the greatest minds in history
        </Text>
      </View>

      <View style={[s.foot, { paddingBottom: insets.bottom + 28 }]}>
        <View style={s.points}>
          {POINTS.map((p) => (
            <Text key={p} style={s.point}>
              {p}
            </Text>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue"
          onPress={() => router.push('/welcome')}
          style={({ pressed }) => [s.arrow, pressed && s.pressed]}
          hitSlop={10}
        >
          <Svg width={24} height={24} viewBox="0 0 24 24">
            <Path d="M4 12h15M13 6l6 6-6 6" stroke="#0E0E0E" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  shade: { position: 'absolute', left: 0, right: 0 },
  head: { paddingHorizontal: 22 },
  kicker: { fontFamily: fonts.semibold, fontSize: 11.5, letterSpacing: 2.4, textTransform: 'uppercase', color: 'rgba(255,255,255,0.8)' },
  title: { fontFamily: fonts.serif, fontSize: 46, lineHeight: 52, color: '#fff', marginTop: 14 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  points: { gap: 4 },
  point: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 1.6, textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' },
  arrow: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
});
