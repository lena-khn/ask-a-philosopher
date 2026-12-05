// Loading skeletons — Figma "State — Loading (skeleton)": soft grey blocks that gently pulse.
import { useEffect, useState } from 'react';
import { Animated, Platform, View, type ViewStyle } from 'react-native';

const native = Platform.OS !== 'web';

export function Skeleton({ w, h, r = 8, style }: { w: number | `${number}%`; h: number; r?: number; style?: ViewStyle }) {
  const [o] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(o, { toValue: 1, duration: 700, useNativeDriver: native }),
        Animated.timing(o, { toValue: 0.5, duration: 700, useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Animated.View accessibilityElementsHidden style={[{ width: w, height: h, borderRadius: r, backgroundColor: '#1E1E1E', opacity: o }, style]} />;
}

/** A few lines of text-shaped skeletons (for a loading book or list). */
export function SkeletonLines({ lines = 6, style }: { lines?: number; style?: ViewStyle }) {
  return (
    <View style={[{ gap: 10 }, style]} accessibilityLabel="Loading">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} w={i % 4 === 3 ? '60%' : '100%'} h={12} r={6} />
      ))}
    </View>
  );
}

/** Skeleton for a list row: circle + two lines. */
export function SkeletonRow() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <Skeleton w={44} h={44} r={22} />
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton w="50%" h={11} r={6} />
        <Skeleton w="85%" h={10} r={5} />
      </View>
    </View>
  );
}
