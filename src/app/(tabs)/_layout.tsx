// Launch v1 tab bar: Home · Chat · Books · Profile (Community is hidden until phase 2).
// A floating pill, 19dp above the bottom, with a white circle behind the active tab.
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { usePathname } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { emitTabRepress } from '@/lib/tab-events';
import { colors, innerHighlight } from '@/theme/tokens';

type IconName = 'home' | 'chat' | 'books' | 'profile';

function TabIcon({ name, color }: { name: IconName; color: string }) {
  const p = { stroke: color, strokeWidth: 1.5, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={24} height={24} viewBox="0 0 20 20">
      {name === 'home' && <Path d="M3 9.2L10 3l7 6.2V17H12.5v-4.5h-5V17H3z" {...p} />}
      {name === 'chat' && <Path d="M10 3.2c4 0 7 2.6 7 5.9s-3 5.9-7 5.9c-.8 0-1.6-.1-2.3-.3L4 16.3l.9-3.2C3.7 12 3 10.6 3 9.1 3 5.8 6 3.2 10 3.2z" {...p} />}
      {name === 'books' && (
        // The owner's shelf: two upright spines and a third book with a slanted top, solid.
        <>
          <Rect x={3.9} y={3} width={1.45} height={14} rx={0.72} fill={color} />
          <Rect x={7.9} y={3} width={1.45} height={14} rx={0.72} fill={color} />
          <Path d="M12.3 3.75L16.1 5.8V16.6H12.3Z" fill={color} stroke={color} strokeWidth={0.8} strokeLinejoin="round" />
        </>
      )}
      {name === 'profile' && (
        <>
          <Circle cx={10} cy={7} r={3.4} {...p} />
          <Path d="M3.8 17c.8-3.2 3.3-5 6.2-5s5.4 1.8 6.2 5" {...p} />
        </>
      )}
    </Svg>
  );
}

const LABELS: Record<IconName, string> = { home: 'Home', chat: 'Chats', books: 'Library', profile: 'Profile' };

const PATHS: Record<IconName, string> = { home: '/', chat: '/chat', books: '/books', profile: '/profile' };

function TabButton({ icon, isFocused: focusedProp, ref: _ref, style: _style, onPress, ...props }: TabTriggerSlotProps & { icon: IconName }) {
  // The trigger's own `style` (a square highlight on Android) is dropped: the circle below is the only highlight.
  // `isFocused` isn't always forwarded through `asChild`, so fall back to the current path.
  const path = usePathname();
  const isFocused = Boolean(focusedProp) || path === PATHS[icon];
  return (
  <Pressable
    {...props}
    onPress={(e) => {
      if (!isFocused) return onPress?.(e);
      // Already here: don't follow the tab's link (that reloads the page on the web).
      e?.preventDefault?.();
      emitTabRepress(icon);
    }}
    accessibilityRole="tab"
    accessibilityLabel={LABELS[icon]}
    accessibilityState={{ selected: isFocused }}
    hitSlop={4}
    android_ripple={undefined}
    style={s.tab}>
    <View style={[s.circle, isFocused && s.active]}>
      <TabIcon name={icon} color={isFocused ? colors.background : '#BDBDBD'} />
    </View>
  </Pressable>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      {/* TabList must be a direct child of Tabs so the triggers register as routes. */}
      <TabList style={[s.pill, innerHighlight, { bottom: 19 + insets.bottom }]}>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icon="home" />
          </TabTrigger>
          <TabTrigger name="chat" href="/chat" asChild>
            <TabButton icon="chat" />
          </TabTrigger>
          <TabTrigger name="books" href="/books" asChild>
            <TabButton icon="books" />
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton icon="profile" />
          </TabTrigger>
      </TabList>
    </Tabs>
  );
}

const s = StyleSheet.create({
  // Figma `Tab bar / Launch (4 tabs)`, scaled up for phones: 64 high, 52dp tab circles.
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    height: 64,
    paddingHorizontal: 6,
    borderRadius: 32,
    backgroundColor: colors.surfaceRaised,
  },
  tab: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  circle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  active: { backgroundColor: '#EBEBEB' },
});
