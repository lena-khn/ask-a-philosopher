// "Continue with Google" — Google's own multicolour G on a light button, as Google's sign-in
// branding rules ask, with an "or" line above it to separate it from the email form.
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { continueWithGoogle } from '@/lib/google';
import { colors, fonts } from '@/theme/tokens';

function GoogleG() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

/**
 * `beforeStart` can stop the sign-in (for example, terms not accepted yet) by returning false.
 * Errors come back through `onError` so the screen shows them in its usual notice.
 */
export function GoogleButton({ onError, beforeStart }: { onError: (message: string) => void; beforeStart?: () => boolean }) {
  const [busy, setBusy] = useState(false);

  async function start() {
    if (busy || (beforeStart && !beforeStart())) return;
    setBusy(true);
    onError('');
    const r = await continueWithGoogle();
    setBusy(false);
    if (!r.ok && !r.cancelled) onError(r.message || 'Google sign-in didn’t work. Please try again.');
  }

  return (
    <View>
      <View style={s.or}>
        <View style={s.rule} />
        <Text style={s.orText}>or</Text>
        <View style={s.rule} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        accessibilityState={{ busy }}
        onPress={start}
        style={({ pressed }) => [s.btn, (pressed || busy) && { opacity: 0.8 }]}>
        {busy ? <ActivityIndicator color="#1F1F1F" /> : <GoogleG />}
        <Text style={s.label}>Continue with Google</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 16 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#3A3A3A' },
  orText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  btn: { height: 52, borderRadius: 26, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  label: { fontFamily: fonts.semibold, fontSize: 16, color: '#1F1F1F' },
});
