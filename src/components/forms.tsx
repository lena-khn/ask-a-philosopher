import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { T } from '@/components/ui';
import { colors, fonts } from '@/theme/tokens';

/** Text field from the Figma `Input/Text field` component (Default / Focused / Error). */
export function Field({ label, error, secure, ...rest }: TextInputProps & { label: string; error?: string; secure?: boolean }) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.box, focused && s.focused, !!error && s.error]}>
        <TextInput
          {...rest}
          accessibilityLabel={label}
          placeholderTextColor="rgba(255,255,255,0.29)"
          secureTextEntry={secure && hidden}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={s.input}
        />
        {secure && (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden((h) => !h)} style={s.eye}>
            <Text style={s.eyeText}>{hidden ? 'Show' : 'Hide'}</Text>
          </Pressable>
        )}
      </View>
      {!!error && <T v="caption" style={{ color: colors.dangerText, marginTop: 6 }}>{error}</T>}
    </View>
  );
}

/** Inline message box for form-level errors or notices. */
export function Notice({ text, tone = 'error' }: { text: string; tone?: 'error' | 'info' }) {
  return (
    <View style={[s.notice, tone === 'error' ? { borderColor: 'rgba(201,93,85,0.5)' } : { borderColor: 'rgba(214,170,90,0.5)' }]}>
      <T v="bodySmall" style={{ color: tone === 'error' ? colors.dangerText : colors.textSecondary }}>{text}</T>
    </View>
  );
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

const s = StyleSheet.create({
  // Figma `Field`: 338×49, radius 62, #1C1C1C; label Medium 13.5 #C5C5C5.
  label: { fontFamily: fonts.medium, fontSize: 15, color: colors.textSecondary, marginBottom: 9 },
  box: { flexDirection: 'row', alignItems: 'center', height: 49, borderRadius: 62, backgroundColor: '#1C1C1C', borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 20 },
  focused: { borderColor: 'rgba(255,255,255,0.35)' },
  error: { borderColor: colors.danger },
  // Web only: remove the browser's own (orange) focus ring; the field border shows focus instead.
  input: { flex: 1, height: 46, color: colors.textPrimary, fontFamily: fonts.medium, fontSize: 15, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  eye: { height: 48, justifyContent: 'center', paddingLeft: 12 },
  eyeText: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.textMuted },
  notice: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 14, backgroundColor: 'rgba(255,255,255,0.02)' },
});
