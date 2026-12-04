// Welcome — matches Figma "Onboarding / 04 Welcome — Begin" (40:51165).
// The artwork mosaic is sized from the screen width (so it shows fully on every phone) and the text
// sits under it; on short screens everything scrolls.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DarkButton } from '@/components/figma';
import { colors, fonts } from '@/theme/tokens';

const ART_RATIO = 560 / 402;

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Never let the artwork take more than ~62% of the screen, so the buttons stay visible.
  const artH = Math.min(width * ART_RATIO, height * 0.62);
  const artW = artH / ART_RATIO;

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 28 }} bounces={false} showsVerticalScrollIndicator={false}>
        <View style={{ height: artH, alignItems: 'center', overflow: 'hidden' }}>
          {/* Artwork mosaic with its fade, exported from Figma (402 × 560 at 1.8×). */}
          <Image source={require('@/assets/art/welcome-mosaic.jpg')} style={{ width: Math.max(artW, width), height: Math.max(artW, width) * ART_RATIO }} contentFit="cover" contentPosition="top" />
        </View>
        <View style={s.bottom}>
          <Text style={s.title}>Think with the great minds of history</Text>
          <Text style={s.subtitle}>
            Converse with philosophers, read their original works and discuss ideas with curious people — all in one place.
          </Text>
          <View style={{ flex: 1, minHeight: 24 }} />
          <DarkButton label="Log in" glass style={{ marginHorizontal: 4 }} onPress={() => router.push('/sign-in')} />
          <View style={{ height: 10 }} />
          <Text accessibilityRole="button" onPress={() => router.push('/sign-up')} style={s.getStarted}>
            Get started
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bottom: { flex: 1, paddingHorizontal: 24, marginTop: -60 },
  title: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 34, color: '#fff' },
  subtitle: { fontFamily: fonts.regular, fontSize: 15.5, lineHeight: 23, color: 'rgba(255,255,255,0.7)', marginTop: 12 },
  getStarted: {
    height: 52,
    lineHeight: 52,
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: '#EDEDED',
    textAlign: 'center',
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: '#0E0E0E',
    marginHorizontal: 4,
  },
});
