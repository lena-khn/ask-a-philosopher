// Sign up — matches Figma "Auth / 05 Sign up" (10:3192).
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AuthScreen } from '@/components/auth-header';
import { GradientButton } from '@/components/figma';
import { Field, Notice, isEmail } from '@/components/forms';
import { GoogleButton } from '@/components/google-button';
import { supabase } from '@/lib/supabase';
import { friendlyAuthError } from '@/state/auth';
import { colors, fonts } from '@/theme/tokens';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'What should the philosophers call you?';
    else if (isEmail(name)) e.name = 'This looks like an email — please enter your name here.';
    if (!isEmail(email)) e.email = 'Please enter a valid email.';
    if (password.length < 8) e.password = 'At least 8 characters.';
    if (!agreed) e.terms = 'Please accept the Terms and Privacy Policy to continue.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setFormError('');
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() } } });
    setBusy(false);
    if (error) return setFormError(friendlyAuthError(error.message));
    if (!data.session) router.push({ pathname: '/verify', params: { email: email.trim() } });
  }

  return (
    <View style={{ flex: 1 }}>
      <AuthScreen
        title="Create your account"
        subtitle="Save your conversations, highlights and reading place — private to you."
        footer={
          <>
            <GradientButton label={busy ? 'Creating account…' : 'Create account'} onPress={submit} disabled={busy} />
            <GoogleButton
              onError={(m) => setFormError(m && friendlyAuthError(m))}
              beforeStart={() => {
                if (!agreed) setErrors({ terms: 'Please accept the Terms and Privacy Policy to continue.' });
                return agreed;
              }}
            />
            <Text style={s.switch} onPress={() => router.replace('/sign-in')}>
              Already have an account? <Text style={s.switchLink}>Log in</Text>
            </Text>
          </>
        }>
        {!!formError && <Notice text={formError} />}
        <Field label="Name" value={name} onChangeText={setName} placeholder="Your first name" autoComplete="name" textContentType="name" error={errors.name} />
        <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" error={errors.email} />
        <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure autoComplete="new-password" textContentType="newPassword" error={errors.password} onSubmitEditing={submit} />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed((a) => !a)} style={s.terms} hitSlop={8}>
          <View style={[s.box, agreed && s.boxOn]}>
            {agreed && (
              <Svg width={10} height={10} viewBox="0 0 10 10">
                <Path d="M2 5.3l2 2 4-4.6" stroke="#0E0E0E" strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            )}
          </View>
          <Text style={s.termsText}>
            I agree to the <Text style={s.termsLink}>Terms of Service</Text> and <Text style={s.termsLink}>Privacy Policy</Text>
          </Text>
        </Pressable>
        {!!errors.terms && <Text style={s.err}>{errors.terms}</Text>}
      </AuthScreen>
    </View>
  );
}

const s = StyleSheet.create({
  terms: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  box: { width: 18, height: 18, borderRadius: 5, borderWidth: 1, borderColor: '#4A4A4A', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: '#EDEDED', borderColor: '#EDEDED' },
  termsText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  termsLink: { fontFamily: fonts.semibold, color: '#fff' },
  err: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.dangerText, marginTop: 6 },
  switch: { fontFamily: fonts.regular, fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 28 },
  switchLink: { fontFamily: fonts.semibold, color: '#fff' },
});
