// The smaller Settings pages: Premium, Email & password, Appearance, Language, Accessibility,
// Philosopher memory, Help, Terms, Privacy policy and Delete account.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Note, Row, Section, SettingsScreen } from '@/components/settings';
import { Toggle } from '@/components/toggle';
import { deleteMyData } from '@/lib/account';
import { LIMITS_ON } from '@/lib/groups';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/state/auth';
import { colors, fonts } from '@/theme/tokens';

function useLocalFlag(key: string, initial: boolean) {
  const [v, setV] = useState(initial);
  useEffect(() => {
    AsyncStorage.getItem(key).then((raw) => raw != null && setV(raw === '1')).catch(() => {});
  }, [key]);
  const set = (next: boolean) => {
    setV(next);
    AsyncStorage.setItem(key, next ? '1' : '0').catch(() => {});
  };
  return [v, set] as const;
}

function Body({ children }: { children: React.ReactNode }) {
  return <Text style={s.body}>{children}</Text>;
}

export default function SettingsPage() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const { session } = useAuth();
  const [reduceMotion, setReduceMotion] = useLocalFlag('reduceMotion', false);
  const [largeText, setLargeText] = useLocalFlag('largeText', false);
  const [memory, setMemory] = useLocalFlag('memoryOn', true);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  switch (page) {
    case 'premium':
      return (
        <SettingsScreen title="Premium">
          <Section title="Your plan">
            <Row label="Free plan" sub={`All books and every philosopher for now${LIMITS_ON ? ' · 10 chats, 1 Mentor session, 1 debate and 1 symposium a day' : ', with no daily limits yet'}`} last />
          </Section>
          <Note>Premium ($4.99 a month or $29.99 a year, with a 7-day free trial) arrives with the Google Play release. Right now every philosopher is open to everyone.</Note>
        </SettingsScreen>
      );
    case 'account':
      return (
        <SettingsScreen title="Email & password">
          <Section title="Signed in as">
            <Row label={session?.user.email ?? ''} last />
          </Section>
          <Section>
            <Row
              label="Send a password reset code"
              last
              onPress={async () => {
                const email = session?.user.email;
                if (!email) return;
                const { error } = await supabase.auth.resetPasswordForEmail(email);
                setMsg(error ? 'Couldn’t send it right now. Try again later.' : `A reset code is on its way to ${email}.`);
              }}
            />
          </Section>
          {msg && <Note>{msg}</Note>}
          <Note>Reset emails start working once the app’s email service is connected.</Note>
        </SettingsScreen>
      );
    case 'appearance':
      return (
        <SettingsScreen title="Appearance">
          <Section title="App">
            <Row label="Dark" value="On" last />
          </Section>
          <Note>Ask a Philosopher is designed in dark. The Reader also has a Light mode — tap “Aa” or the moon while reading.</Note>
        </SettingsScreen>
      );
    case 'language':
      return (
        <SettingsScreen title="Language">
          <Section title="App language">
            <Row label="English" value="✓" last />
          </Section>
          <Note>More languages are planned. Books in their original language (Greek, Latin, German, French, Chinese…) are already in the Library — search “Original languages”.</Note>
        </SettingsScreen>
      );
    case 'accessibility':
      return (
        <SettingsScreen title="Accessibility">
          <Section>
            <Row label="Reduce motion" sub="Fewer animations and slide-ins" right={<Toggle value={reduceMotion} onChange={setReduceMotion} label="Reduce motion" />} />
            <Row label="Larger text in the Reader" sub="Starts books one size bigger" last right={<Toggle value={largeText} onChange={setLargeText} label="Larger text in the Reader" />} />
          </Section>
          <Note>Every button has a 48dp touch area and a screen-reader label.</Note>
        </SettingsScreen>
      );
    case 'memory':
      return (
        <SettingsScreen title="Philosopher memory">
          <Section>
            <Row label="Long-term memory" sub="Philosophers remember what you told them in earlier chats" last right={<Toggle value={memory} onChange={setMemory} label="Long-term memory" />} />
          </Section>
          <Note>Memories are only things you said, private to you, and never used to train AI. Philosophers don’t remember earlier chats yet: each chat keeps only its own conversation. This switch is for when memory arrives.</Note>
        </SettingsScreen>
      );
    case 'help':
      return (
        <SettingsScreen title="Help & support">
          <Section>
            <Row label="How sources and labels work" sub="Quotation · Documented teaching · AI interpretation · Uncertain" />
            <Row label="Contact support" sub="We usually answer within two days" onPress={() => Linking.openURL('mailto:askaphilosopher.app@gmail.com').catch(() => setMsg('No email app found. Write to askaphilosopher.app@gmail.com'))} last />
          </Section>
          <Note>Every philosopher is an AI speaking from their writings. Quotations are checked word for word against the books; anything else is labelled.</Note>
          {msg && <Note>{msg}</Note>}
        </SettingsScreen>
      );
    case 'terms':
    case 'privacy-policy':
      return (
        <SettingsScreen title={page === 'terms' ? 'Terms of service' : 'Privacy policy'}>
          <Body>
            {page === 'terms'
              ? 'Draft — the final Terms of Service will be published before launch. In short: the philosophers are AI interpretations, not the real people; quotations come from public-domain translations; you keep ownership of what you write; younger readers should use the app with a parent or guardian.'
              : 'Draft — the final Privacy Policy will be published before launch. In short: your chats, journal and highlights are private to you; we never sell your data; you can export or delete it any time in Settings → Your data.'}
          </Body>
        </SettingsScreen>
      );
    case 'delete':
      return (
        <SettingsScreen title="Delete account">
          <Body>
            This deletes your notes, highlights, reading progress and chats, on this phone and in your account, then signs you out. Your sign-in is removed by us within 30 days. This can’t be undone.
          </Body>
          <View style={{ marginHorizontal: 22, marginTop: 22, gap: 10 }}>
            {!confirm ? (
              <Pressable accessibilityRole="button" onPress={() => setConfirm(true)} style={[s.btn, { backgroundColor: '#2A1513', borderColor: colors.danger }]}>
                <Text style={[s.btnText, { color: colors.dangerText }]}>Delete my account</Text>
              </Pressable>
            ) : (
              <>
                <Text style={[s.body, { marginHorizontal: 0, color: '#fff' }]}>Are you sure? Everything above will be deleted.</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={deleting}
                  onPress={() => {
                    setDeleting(true);
                    setMsg(null);
                    deleteMyData().catch(() => {
                      setDeleting(false);
                      setMsg('Couldn’t reach the server, so nothing was deleted. Check your connection and try again.');
                    });
                  }}
                  style={[s.btn, { backgroundColor: colors.danger, borderColor: colors.danger, opacity: deleting ? 0.6 : 1 }]}>
                  <Text style={[s.btnText, { color: '#fff' }]}>{deleting ? 'Deleting…' : 'Yes, delete everything'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => router.back()} style={[s.btn, { borderColor: '#313131' }]}>
                  <Text style={s.btnText}>Keep my account</Text>
                </Pressable>
              </>
            )}
            {msg && <Text style={[s.body, { marginHorizontal: 0, color: colors.dangerText }]}>{msg}</Text>}
          </View>
        </SettingsScreen>
      );
    default:
      return (
        <SettingsScreen title="Settings">
          <Body>This page doesn’t exist.</Body>
        </SettingsScreen>
      );
  }
}

const s = StyleSheet.create({
  body: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 22, color: colors.textSecondary, marginHorizontal: 22, marginTop: 6 },
  btn: { height: 50, borderRadius: 25, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.semibold, fontSize: 15.5, color: '#fff' },
});
