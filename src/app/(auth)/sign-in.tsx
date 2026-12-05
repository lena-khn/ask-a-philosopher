// Log in — matches Figma "Auth / 06 Log in" (10:4809).
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AuthScreen } from '@/components/auth-header';
import { GradientButton } from '@/components/figma';
import { Field, Notice, isEmail } from '@/components/forms';
import { GoogleButton } from '@/components/google-button';
import { supabase } from '@/lib/supabase';
import { friendlyAuthError } from '@/state/auth';
import { colors, fonts } from '@/theme/tokens';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!isEmail(email) || !password) return setFormError('Enter your email and password.');
    setBusy(true);
    setFormError('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (!error) return; // the auth guard moves you to Home
    if (error.message.toLowerCase().includes('not confirmed')) {
      await supabase.auth.resend({ type: 'signup', email: email.trim() });
      return router.push({ pathname: '/verify', params: { email: email.trim() } });
    }
    setFormError(friendlyAuthError(error.message));
  }

  return (
    <View style={{ flex: 1 }}>
      <AuthScreen
        title="Welcome back"
        subtitle="Continue where you left off."
        footer={
          <>
            <GradientButton label={busy ? 'Logging in…' : 'Log in'} onPress={submit} disabled={busy} />
            <GoogleButton onError={(m) => setFormError(m && friendlyAuthError(m))} />
            <Text style={s.switch} onPress={() => router.replace('/sign-up')}>
              New here? <Text style={s.switchLink}>Create an account</Text>
            </Text>
          </>
        }>
        {!!formError && <Notice text={formError} />}
        <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
        <Field label="Password" value={password} onChangeText={setPassword} placeholder="Your password" secure autoComplete="current-password" textContentType="password" onSubmitEditing={submit} />
        <Text accessibilityRole="button" style={s.forgot} onPress={() => router.push({ pathname: '/reset', params: { email: email.trim() } })}>
          Forgot password?
        </Text>
      </AuthScreen>
    </View>
  );
}

const s = StyleSheet.create({
  forgot: { fontFamily: fonts.medium, fontSize: 15, color: '#ADADAD', paddingVertical: 6 },
  switch: { fontFamily: fonts.regular, fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 28 },
  switchLink: { fontFamily: fonts.semibold, color: '#fff' },
});
