// Settings → Premium. Premium members: Figma "Settings · Subscription" (148:181667).
// Free plan: what's included today, and the way to Premium.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PAINTINGS } from '@/components/figma';
import { Note, Row, Section, SettingsScreen } from '@/components/settings';
import { ALL_COUNT, FREE_COUNT, FREE_LIMITS, PLANS, TRIAL_DAYS, changePlan, daysUntil, formatDate, manageInPlay, restore, usePremium } from '@/lib/premium';
import { colors, fonts } from '@/theme/tokens';

export function SubscriptionPage() {
  const st = usePremium();
  const [msg, setMsg] = useState<string | null>(null);

  async function onRestore() {
    setMsg(null);
    setMsg((await restore()).message);
  }

  if (!st.premium) {
    const limits = `${FREE_LIMITS.chat} chat messages, ${FREE_LIMITS.mentor} Mentor session, ${FREE_LIMITS.debate} Debate and ${FREE_LIMITS.symposium} Symposium a day`;
    return (
      <SettingsScreen title="Premium">
        <Section title="Your plan">
          <Row
            label="Free plan"
            sub={st.freePlanOn ? `${FREE_COUNT} philosophers and every book · ${limits}` : `Every philosopher and every book, with no daily limits for now`}
            last
          />
        </Section>
        <Section>
          <Row label="See Premium" sub={`All ${ALL_COUNT} philosophers, no daily limits · ${TRIAL_DAYS} days free`} value={`from ${PLANS.monthly.price}`} onPress={() => router.push('/premium' as never)} />
          <Row label="Restore purchase" sub="Use Premium on a new phone" onPress={onRestore} last />
        </Section>
        {msg && <Note>{msg}</Note>}
      </SettingsScreen>
    );
  }

  const plan = st.plan ? PLANS[st.plan] : null;
  const other = st.plan === 'yearly' ? 'monthly' : 'yearly';
  const end = formatDate(st.expiresAt);
  const daysLeft = daysUntil(st.expiresAt);
  const summary = st.inTrial
    ? `Trial ends ${end}. Then ${plan?.price ?? ''} a ${plan?.per ?? 'period'}${st.autoRenewing ? '' : ' — you’ve cancelled, so you won’t be charged'}.`
    : st.autoRenewing
      ? `Renews ${end} for ${plan?.price ?? ''} a ${plan?.per ?? 'period'}.`
      : `Cancelled. Premium stays on until ${end}.`;

  return (
    <SettingsScreen title="Subscription">
      <View style={s.card}>
        <Image source={PAINTINGS.athens} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
        <LinearGradient colors={['rgba(14,14,14,0.55)', 'rgba(14,14,14,0.85)']} style={StyleSheet.absoluteFill} />
        <Text style={s.eyebrow}>YOUR PLAN</Text>
        <Text style={s.plan}>Premium{plan ? ` · ${plan.label}` : ''}</Text>
        <View style={s.stateRow}>
          <View style={s.dot} />
          <Text style={s.state}>{st.inTrial ? `Free trial · ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left` : 'Active'}</Text>
        </View>
        <Text style={s.summary}>{summary}</Text>
      </View>

      <Section title="Plan">
        {st.plan && <Row label="Change plan" sub={`Switch to ${other} (${PLANS[other].price})`} onPress={changePlan} />}
        <Row label="Manage in Google Play" sub="Payment method, cancel subscription" onPress={manageInPlay} />
        <Row label="Restore purchase" sub="Use Premium on a new phone" onPress={onRestore} last />
      </Section>
      {msg && <Note>{msg}</Note>}

      <Section title="If you cancel">
        <View style={s.bullets}>
          {[
            'Cancel during the trial and you pay nothing.',
            'You keep Premium until the end of the time you paid for.',
            'Your books, Notebook, highlights and chats always stay yours.',
          ].map((t) => (
            <View key={t} style={s.bullet}>
              <View style={s.bulletDot} />
              <Text style={s.bulletText}>{t}</Text>
            </View>
          ))}
        </View>
      </Section>
    </SettingsScreen>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 22, borderRadius: 14, overflow: 'hidden', padding: 16, minHeight: 148, justifyContent: 'flex-end' },
  eyebrow: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 1.4, color: colors.gold },
  plan: { fontFamily: fonts.serif, fontSize: 24, color: '#fff', marginTop: 6 },
  stateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.online },
  state: { fontFamily: fonts.medium, fontSize: 12, color: '#fff' },
  summary: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginTop: 8 },
  bullets: { padding: 14, gap: 10 },
  bullet: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  bulletDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.gold, marginTop: 7 },
  bulletText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textSecondary },
});
