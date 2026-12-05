// Welcome — swipeable, full-bleed paintings (one thinker per slide), in the style of an art-museum app:
// a small caps label, a huge serif name with a "1/4" counter, birth and death dates, and a strip of
// round portraits that also works as the page picker. The dark fades are live gradients drawn over
// the painting (not baked into the image), so they line up on every screen size.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/theme/tokens';

type Slide = {
  key: string;
  label: string;
  name: string[]; // one entry per line
  born: string;
  died: string;
  line: string;
  art: number;
  /** Where the face is in the painting, so the crop keeps it in view. */
  focus: { left: `${number}%`; top: `${number}%` };
  portrait: number;
  short: string;
};

const SLIDES: Slide[] = [
  {
    key: 'socrates',
    label: 'Ask the greats',
    name: ['Socrates'],
    born: 'c. 470 BC',
    died: '399 BC',
    line: 'Talk with 30 thinkers. Each one answers in their own voice, from their own words.',
    art: require('@/assets/art/death-of-socrates.jpg'),
    focus: { left: '64%', top: '30%' },
    portrait: require('@/assets/portraits/socrates.png'),
    short: 'Socrates',
  },
  {
    key: 'aristotle',
    label: 'Read the originals',
    name: ['Aristotle'],
    born: '384 BC',
    died: '322 BC',
    line: 'Their real books, free to read, with help whenever a line gets hard.',
    art: require('@/assets/art/rembrandt-aristotle.jpg'),
    focus: { left: '56%', top: '30%' },
    portrait: require('@/assets/portraits/aristotle.png'),
    short: 'Aristotle',
  },
  {
    key: 'marcus',
    label: 'Find a mentor',
    name: ['Marcus', 'Aurelius'],
    born: 'AD 121',
    died: 'AD 180',
    line: 'Bring a problem from your own life and think it through with him.',
    art: require('@/assets/art/lastwords.jpg'),
    focus: { left: '55%', top: '20%' },
    portrait: require('@/assets/portraits/marcus-aurelius.png'),
    short: 'Marcus',
  },
  {
    key: 'napoleon',
    label: 'Argue back',
    name: ['Napoleon'],
    born: '1769',
    died: '1821',
    line: 'Debate him one on one, or seat three great minds at the same table.',
    art: require('@/assets/art/arcole.jpg'),
    focus: { left: '50%', top: '20%' },
    portrait: require('@/assets/portraits/napoleon.png'),
    short: 'Napoleon',
  },
];

const MORE = 30 - SLIDES.length;
const FACE = 54;

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(0);
  // While a tap on the strip is scrolling the pager, ignore the in-between pages it passes.
  const target = useRef<number | null>(null);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (target.current !== null) {
      if (Math.abs(e.nativeEvent.contentOffset.x - target.current * width) < 2) target.current = null;
      return;
    }
    if (i !== index && i >= 0 && i < SLIDES.length) setIndex(i);
  };
  const goTo = (i: number) => {
    target.current = i;
    setIndex(i);
    pager.current?.scrollTo({ x: i * width, animated: true });
  };

  // Height of the fixed controls at the bottom (portrait strip + two buttons); slide text sits above them.
  const controlsH = FACE + 8 + 18 + 22 + 52 + 10 + 52 + insets.bottom + 16 + 22;

  return (
    <View style={s.screen}>
      <ScrollView ref={pager} horizontal pagingEnabled bounces={false} showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32}>
        {SLIDES.map((slide, i) => (
          <View key={slide.key} style={{ width, height }} accessible accessibilityLabel={`${slide.name.join(' ')}, ${slide.born} to ${slide.died}. ${slide.line}`}>
            <Image source={slide.art} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={slide.focus} />
            <LinearGradient colors={['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']} style={[s.topShade, { height: insets.top + 140 }]} />
            <LinearGradient
              colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.9)', '#000']}
              locations={[0, 0.3, 0.62, 1]}
              style={[s.bottomShade, { height: height * 0.7 }]}
            />
            <View style={[s.copy, { bottom: controlsH }]}>
              <Text style={s.label}>{slide.label}</Text>
              {slide.name.map((part, n) => (
                <View key={part} style={s.nameRow}>
                  <Text style={s.name} numberOfLines={1} adjustsFontSizeToFit>
                    {part}
                  </Text>
                  {n === 0 ? (
                    <Text style={s.counter}>
                      {i + 1}/{SLIDES.length}
                    </Text>
                  ) : null}
                </View>
              ))}
              <View style={s.dates}>
                <View>
                  <Text style={s.dateLabel}>Born</Text>
                  <Text style={s.date}>{slide.born}</Text>
                </View>
                <View style={s.dateRule} />
                <View style={s.dateEnd}>
                  <Text style={s.dateLabel}>Died</Text>
                  <Text style={s.date}>{slide.died}</Text>
                </View>
              </View>
              <Text style={s.line}>{slide.line}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Fixed top bar */}
      <View style={[s.top, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
        <Text style={s.brand}>Ask a Philosopher</Text>
      </View>

      {/* Fixed bottom controls */}
      <View style={[s.controls, { paddingBottom: insets.bottom + 16 }]} pointerEvents="box-none">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}>
          {SLIDES.map((slide, i) => {
            const active = i === index;
            return (
              <Pressable
                key={slide.key}
                accessibilityRole="button"
                accessibilityLabel={`Show ${slide.name.join(' ')}`}
                accessibilityState={{ selected: active }}
                onPress={() => goTo(i)}
                style={s.thumb}
              >
                <View style={[s.ring, active && s.ringActive]}>
                  <Image source={slide.portrait} style={s.face} contentFit="cover" />
                </View>
                <Text style={[s.thumbName, active && s.thumbNameActive]} numberOfLines={1}>
                  {slide.short}
                </Text>
              </Pressable>
            );
          })}
          <View style={s.thumb}>
            <View style={s.ring}>
              <View style={[s.face, s.more]}>
                <Text style={s.moreText}>+{MORE}</Text>
              </View>
            </View>
            <Text style={s.thumbName}>more</Text>
          </View>
        </ScrollView>

        <Pressable accessibilityRole="button" onPress={() => router.push('/sign-up')} style={({ pressed }) => [s.cta, pressed && s.pressed]}>
          <Text style={s.ctaText}>Get started</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/sign-in')} style={({ pressed }) => [s.login, pressed && s.pressed]}>
          <Text style={s.loginText}>Log in</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  pressed: { opacity: 0.75 },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0 },

  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: fonts.serif, fontSize: 19, color: '#fff' },

  copy: { position: 'absolute', left: 22, right: 22 },
  label: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 2.2, textTransform: 'uppercase', color: 'rgba(255,255,255,0.78)', marginBottom: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start' },
  name: { fontFamily: fonts.serif, fontSize: 62, lineHeight: 68, color: '#fff', flexShrink: 1 },
  counter: { fontFamily: fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)', marginLeft: 8, marginTop: 10 },
  dates: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 14 },
  dateEnd: { alignItems: 'flex-end' },
  dateRule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.35)', marginHorizontal: 14, marginBottom: 8 },
  dateLabel: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase', color: 'rgba(255,255,255,0.55)' },
  date: { fontFamily: fonts.semibold, fontSize: 15, color: '#fff', marginTop: 2 },
  line: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: 'rgba(255,255,255,0.82)', marginTop: 16 },

  controls: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  strip: { paddingHorizontal: 16, gap: 6, paddingBottom: 22 },
  thumb: { width: 66, alignItems: 'center' },
  ring: { width: FACE + 8, height: FACE + 8, borderRadius: (FACE + 8) / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  ringActive: { borderColor: '#fff' },
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, backgroundColor: colors.surfaceCard },
  more: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
  moreText: { fontFamily: fonts.semibold, fontSize: 14, color: '#fff' },
  thumbName: { fontFamily: fonts.medium, fontSize: 11, color: 'rgba(255,255,255,0.55)', marginTop: 4 },
  thumbNameActive: { color: '#fff' },

  cta: { marginHorizontal: 20, height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontFamily: fonts.semibold, fontSize: 16, color: '#0E0E0E' },
  login: {
    marginHorizontal: 20,
    marginTop: 10,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  loginText: { fontFamily: fonts.semibold, fontSize: 16, color: '#fff' },
});
