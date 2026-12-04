// Password reset with an emailed code, then a new password —
// Figma "Auth / 07 Forgot password" (10:6416) and "Auth / 09 New password" (10:9596).
// Needs a custom email service (SMTP) so the "Reset password" template can include {{ .Token }}.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth-header';
import { GradientButton } from '@/components/figma';
import { Field, Notice, isEmail } from '@/components/forms';
import { supabase } from '@/lib/supabase';
import { friendlyAuthError } from '@/state/auth';

export default function Reset() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ text: string; tone: 'error' | 'info' } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!isEmail(email)) return setMsg({ text: 'Please enter a valid email.', tone: 'error' });
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setBusy(false);
    if (error) return setMsg({ text: friendlyAuthError(error.message), tone: 'error' });
    setSent(true);
    setMsg({ text: `If there’s an account for ${email.trim()}, a code is on its way.`, tone: 'info' });
  }

  async function save() {
    if (password.length < 8) return setMsg({ text: 'Your new password needs at least 8 characters.', tone: 'error' });
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
    if (error) {
      setBusy(false);
      return setMsg({ text: friendlyAuthError(error.message), tone: 'error' });
    }
    const { error: e2 } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (e2) setMsg({ text: friendlyAuthError(e2.message), tone: 'error' });
  }

  return (
    <AuthScreen
      title={sent ? 'Choose a new password' : 'Forgot password?'}
      subtitle={sent ? 'Enter the code from the email and your new password.' : 'Enter your email and we’ll send you a code to reset it.'}
      footer={<GradientButton label={busy ? (sent ? 'Saving…' : 'Sending…') : sent ? 'Save new password' : 'Send code'} onPress={sent ? save : send} disabled={busy} />}>
      {msg && <Notice text={msg.text} tone={msg.tone} />}
      <Field label="Email" value={email} onChangeText={setEmail} editable={!sent} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com" />
      {sent && (
        <>
          <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={8} placeholder="123456" />
          <Field label="New password" value={password} onChangeText={setPassword} secure autoComplete="new-password" placeholder="At least 8 characters" onSubmitEditing={save} />
        </>
      )}
    </AuthScreen>
  );
}
