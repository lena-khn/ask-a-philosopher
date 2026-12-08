// Premium plans — Figma "Premium · Plans" (146:175325), with the owner's 8 Dec 2026 plan:
// $5.99 a month or yearly, 7-day free trial, all 30 philosophers and no daily limits.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { GradientButton, PAINTINGS, goBack } from '@/components/figma';
import { PortraitStack } from '@/components/ui';
import { PHILOSOPHERS } from '@/data/philosophers';
import { ALL_COUNT, FREE_COUNT, PLANS, TRIAL_DAYS, YEARLY_SAVING, buy, loadPrices, restore, usePremium, type PlanId } from '@/lib/premium';
import { colors, fonts } from '@/theme/tokens';

const SITE = 'https://ask-a-philosopher-web.vercel.app';

const FEATURES = [
  { title: `All ${ALL_COUNT} philosophers`, sub: 'Lao Tzu, Confucius, Kant, Diogenes and more' },
  { title: 'No daily limits', sub: 'Talk with any philosopher as long as you like' },
  { title: 'Mentor, Debate and Symposium', sub: 'As many sessions as you want, not one a day' },
  { title: 'AI help in every book', sub: 'Ask and Explain simply on any passage' },
];

function Check() {
  return (
    <View style={s.check}>
      <Svg width={10} height={10} viewBox="0 0 10 10">
        <Path d="M2 5.2 4.1 7.2 8 2.9" stroke={colors.gold} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

export default function Premium() {
  const insets = useSafeAreaInsets();
  const status = usePremium();
  const [plan, setPlan] = useState<PlanId>('yearly');
  const [prices, setPrices] = useState<Partial<Record<PlanId, string>>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    loadPrices().then(setPrices);
  }, []);

  const price = (p: PlanId) => prices[p] ?? PLANS[p].price;
  const perMonth = `$${(PLANS.yearly.amount / 12).toFixed(2)} a month · billed yearly`;
  const premiumPortraits = PHILOSOPHERS.filter((p) => !p.free).slice(0, 7).map((p) => p.portrait);
  const more = ALL_COUNT - FREE_COUNT - premiumPortraits.length;

  async function start() {
    setBusy(true);
    setMsg(null);
    const r = await buy(plan);
    setBusy(false);
    if (r.ok) router.replace('/settings/premium');
    else if (r.message) setMsg(r.message);
  }

  async function onRestore() {
    setMsg(null);
    const r = await restore();
    setMsg(r.message);
  }

  // Already Premium (or just restored): show the subscription page instead.
  useEffect(() => {
    if (status.premium) router.replace('/settings/premium');
  }, [status.premium]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={s.hero}>
          <Image source={PAINTINGS.athens} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" accessibilityIgnoresInvertColors />
          <LinearGradient colors={['rgba(14,14,14,0)', 'rgba(14,14,14,0.55)', colors.background]} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={goBack} style={[s.close, { top: insets.top + 12 }]}>
            <Svg width={14} height={14} viewBox="0 0 14 14">
              <Path d="M2 2l10 10M12 2 2 12" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
            </Svg>
          </Pressable>
        </View>

        <View style={s.body}>
          <Text style={s.eyebrow}>ASK A PHILOSOPHER PREMIUM</Text>
          <Text style={s.title}>{'Every philosopher.\nEvery question.'}</Text>
          <Text style={s.lead}>Talk with all {ALL_COUNT} philosophers, as often as you like, and go deeper in every book.</Text>

          <View style={s.portraits}>
            <PortraitStack sources={premiumPortraits} size={36} />
            {more > 0 && <Text style={s.more}>+{more} more</Text>}
          </View>

          <View style={{ gap: 14, marginTop: 22 }}>
            {FEATURES.map((f) => (
              <View key={f.title} style={s.feature}>
                <Check />
                <View style={{ flex: 1 }}>
                  <Text style={s.featureTitle}>{f.title}</Text>
                  <Text style={s.featureSub}>{f.sub}</Text>
                </View>
              </View>
            ))}
          </View>

          <GradientButton label={busy ? 'Opening Google Play…' : `Start ${TRIAL_DAYS}-day free trial`} onPress={start} disabled={busy} style={{ marginTop: 26 }} />
          <Text style={s.small}>
            {TRIAL_DAYS} days free, then {price(plan)}/{PLANS[plan].per} · cancel anytime
          </Text>
          {msg && <Text style={s.msg}>{msg}</Text>}

          <View style={s.freeCard}>
            <Text style={s.freeEyebrow}>ALWAYS FREE FOR EVERYONE</Text>
            <Text style={s.freeText}>Every book in the library · daily passage · your Notebook · sources on every answer · offline reading · {FREE_COUNT} philosophers</Text>
          </View>

          <Text style={s.choose}>Choose your plan</Text>
          {(['yearly', 'monthly'] as const).map((p) => {
            const on = plan === p;
            return (
              <Pressable key={p} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPlan(p)} style={[s.plan, on && s.planOn]}>
                <View style={[s.radio, on && s.radioOn]}>{on && <View style={s.radioDot} />}</View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={s.planName}>{PLANS[p].label}</Text>
                    {p === 'yearly' && YEARLY_SAVING > 0 && (
                      <View style={s.save}>
                        <Text style={s.saveText}>Save {YEARLY_SAVING}%</Text>
                      </View>
                    )}
                  </View>
                  <Text style={s.planSub}>{p === 'yearly' ? perMonth : 'Billed monthly'}</Text>
                </View>
                <Text style={s.planPrice}>{price(p)}</Text>
              </Pressable>
            );
          })}

          <Text style={s.legal}>
            Free for {TRIAL_DAYS} days, then {price(plan)} a {PLANS[plan].per}, renewing automatically. Cancel anytime in Google Play — no charge if you cancel during the trial. The free trial is for first-time subscribers.
          </Text>
          <View style={s.links}>
            <Text accessibilityRole="button" onPress={onRestore} style={s.link}>
              Restore purchase
            </Text>
            <Text accessibilityRole="link" onPress={() => Linking.openURL(`${SITE}/terms`)} style={s.link}>
              Terms
            </Text>
            <Text accessibilityRole="link" onPress={() => Linking.openURL(`${SITE}/privacy`)} style={s.link}>
              Privacy
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { height: 270, backgroundColor: '#1A1A1A' },
  close: { position: 'absolute', right: 22, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(14,14,14,0.7)', alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 22, marginTop: -8 },
  eyebrow: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 1.4, color: colors.gold },
  title: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 36, color: '#fff', marginTop: 10 },
  lead: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.textSecondary, marginTop: 10 },
  portraits: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  more: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  feature: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  check: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.gold, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  featureTitle: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
  featureSub: { fontFamily: fonts.regular, fontSize: 11.5, color: colors.textMuted, marginTop: 2 },
  small: { fontFamily: fonts.regular, fontSize: 11, color: colors.textSecondary, textAlign: 'center', marginTop: 10 },
  msg: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18, color: colors.dangerText, textAlign: 'center', marginTop: 10 },
  freeCard: { marginTop: 22, padding: 14, borderRadius: 12, backgroundColor: '#161616' },
  freeEyebrow: { fontFamily: fonts.medium, fontSize: 9.5, letterSpacing: 1.3, color: colors.textMuted },
  freeText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginTop: 6 },
  choose: { fontFamily: fonts.medium, fontSize: 15, color: '#fff', marginTop: 26, marginBottom: 12 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#2A2A2A', backgroundColor: '#1A1A1A', marginBottom: 12 },
  planOn: { borderColor: colors.gold, backgroundColor: '#1F1B14' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.4, borderColor: '#6A6A6A', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.gold },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.gold },
  planName: { fontFamily: fonts.medium, fontSize: 14.5, color: '#fff' },
  planSub: { fontFamily: fonts.regular, fontSize: 11.5, color: colors.textMuted, marginTop: 2 },
  save: { backgroundColor: colors.gold, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  saveText: { fontFamily: fonts.medium, fontSize: 10, color: '#1A1408' },
  planPrice: { fontFamily: fonts.semibold, fontSize: 15, color: '#fff' },
  legal: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 17, color: colors.textMuted, textAlign: 'center', marginTop: 6 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 14 },
  link: { fontFamily: fonts.regular, fontSize: 11.5, color: colors.textSecondary, padding: 4 },
});
