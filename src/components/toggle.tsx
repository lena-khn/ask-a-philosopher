// Toggle — the Figma `Toggle` component (9:60): 40×22, radius 11.
// Off: #1C1C1C track, #313131 border, grey knob on the left. On: #EBEBEB track, black knob on the right.
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const [x] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.timing(x, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: false }).start();
  }, [value, x]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={13}
      style={[s.track, { backgroundColor: value ? '#EBEBEB' : '#1C1C1C' }]}>
      <Animated.View
        style={[
          s.knob,
          {
            backgroundColor: value ? '#0E0E0E' : '#9C9C9C',
            transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }],
          },
        ]}
      />
    </Pressable>
  );
}

const s = StyleSheet.create({
  track: { width: 40, height: 22, borderRadius: 11, borderWidth: 1, borderColor: '#313131', justifyContent: 'center', paddingHorizontal: 2 },
  knob: { width: 16, height: 16, borderRadius: 8 },
});
