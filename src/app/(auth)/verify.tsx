// Email confirmation with a 6-digit code — Figma "Auth / 08 Check your inbox" (10:8006).
// Needs a custom email service (SMTP) so the "Confirm signup" template can include {{ .Token }}.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { AuthScreen } from '@/components/auth-header';
import { GradientButton } from '@/components/figma';
import { Field, Notice } from '@/components/forms';
import { supabase } from '@/lib/supabase';
import { friendlyAuthError } from '@/state/auth';
import { colors, fonts } from '@/theme/tokens';

export default function Verify() {
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ text: string; tone: 'error' | 'info' } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!/^\d{6,8}$/.test(code.trim())) return setMsg({ text: 'Enter the code from the email.', tone: 'error' });
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'signup' });
    setBusy(false);
    if (error) setMsg({ text: friendlyAuthError(error.message), tone: 'error' });
  }

  async function resend() {
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    setMsg(error ? { text: friendlyAuthError(error.message), tone: 'error' } : { text: 'A new code is on its way.', tone: 'info' });
  }

  return (
    <AuthScreen
      title="Check your inbox"
      subtitle={`We sent a code to ${email}. Enter it to confirm your account.`}
      footer={
        <>
          <GradientButton label={busy ? 'Checking…' : 'Confirm'} onPress={submit} disabled={busy} />
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.textMuted, textAlign: 'center', marginTop: 28 }} onPress={resend}>
            Didn’t get it? <Text style={{ fontFamily: fonts.semibold, color: '#fff' }}>Send a new code</Text>
          </Text>
        </>
      }>
      {msg && <Notice text={msg.text} tone={msg.tone} />}
      <Field label="Code" value={code} onChangeText={setCode} placeholder="123456" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={8} onSubmitEditing={submit} />
    </AuthScreen>
  );
}
