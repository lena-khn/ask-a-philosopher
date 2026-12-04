// The Symposium — Discover (Figma 44:55867) with the "New symposium" quick start sheet (105:135583).
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Painting, PlusIcon, Sheet, Stack, vsNames } from '@/components/dialogue';
import { GradientButton, GreekKey, HeaderBar } from '@/components/figma';
import { DotGrid, Portrait } from '@/components/ui';
import { PHILOSOPHERS, byId } from '@/data/philosophers';
import { FEATURED, ROMAN, formatOf, newSymposium, useSessions, type Symposium } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

const MAX = 3;

function Chevron() {
  return (
    <Svg width={7} height={12} viewBox="0 0 7 12">
      <Path d="M1 1l5 5-5 5" stroke="#9A9A9A" strokeWidth={1.3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const STATUS_LABEL = (s: Symposium) => (s.status === 'ended' ? (s.saved ? 'Saved' : 'Ended') : s.status === 'paused' ? 'Paused' : s.saved ? 'Saved' : 'Live');

export default function SymposiumDiscover() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string; with?: string }>();
  const mine = useSessions('symposium');
  const [allFeatured, setAllFeatured] = useState(false);
  const [allMine, setAllMine] = useState(false);
  const [sheet, setSheet] = useState(!!params.q || !!params.with);
  const [question, setQuestion] = useState(params.q ?? '');
  const [members, setMembers] = useState<string[]>(params.with ? params.with.split(',').filter((m) => byId(m)) : []);
  const [picking, setPicking] = useState(false);
  const [starting, setStarting] = useState(false);

  function open(q = '', m: string[] = []) {
    setQuestion(q);
    setMembers(m);
    setSheet(true);
  }

  function toggle(id: string) {
    setMembers((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX ? cur : [...cur, id]));
  }

  async function start() {
    if (!question.trim() || members.length < 2 || starting) return;
    setStarting(true);
    const s = await newSymposium(question, members);
    setStarting(false);
    setSheet(false);
    router.push({ pathname: '/symposium/[id]', params: { id: s.id } });
  }

  const featured = allFeatured ? FEATURED : FEATURED.slice(0, 4);
  const shownMine = allMine ? mine : mine.slice(0, 3);

  return (
    <View style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        <HeaderBar title="The Symposium" />
        <View style={{ paddingHorizontal: 22, marginTop: 24 }}>
          <Painting art="athens" height={250}>
            <LinearGradient colors={['rgba(14,14,14,0.15)', 'rgba(14,14,14,0.55)', 'rgba(14,14,14,0.85)']} style={StyleSheet.absoluteFill} />
            <View style={s.heroBody}>
              <Text style={s.heroEyebrow}>A GATHERING OF MINDS</Text>
              <Text style={s.heroTitle}>Watch great thinkers argue the questions that matter.</Text>
              <Pressable accessibilityRole="button" onPress={() => open()} style={s.heroBtn}>
                <Text style={s.heroBtnText}>Start a symposium</Text>
                <Text style={s.heroArrow}>→</Text>
              </Pressable>
            </View>
          </Painting>

          <View style={s.sectionHead}>
            <Text style={s.h2}>Featured questions</Text>
            <Text accessibilityRole="button" onPress={() => setAllFeatured((v) => !v)} style={s.link}>{allFeatured ? 'Less' : 'See all'}</Text>
          </View>
          {featured.map((f, i) => (
            <Pressable
              key={f.question}
              accessibilityRole="button"
              accessibilityLabel={`${f.question}: ${vsNames(f.members)}`}
              onPress={() => open(f.question, f.members)}
              style={({ pressed }) => [s.featRow, i < featured.length - 1 && s.divider, pressed && { opacity: 0.8 }]}>
              <Text style={s.roman}>{ROMAN[i] ?? i + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.featQ}>{f.question}</Text>
                <View style={s.featMeta}>
                  <Stack ids={f.members} size={22} />
                  <Text style={s.featSub} numberOfLines={1}>{formatOf(f.members)} · {vsNames(f.members)}</Text>
                </View>
              </View>
              <Chevron />
            </Pressable>
          ))}

          <View style={{ marginTop: 24 }}>
            <GreekKey width={358} color="#4A4A4A" />
          </View>

          <View style={s.sectionHead}>
            <Text style={s.h2}>Your symposia</Text>
            {mine.length > 3 && <Text accessibilityRole="button" onPress={() => setAllMine((v) => !v)} style={s.link}>{allMine ? 'Less' : 'History'}</Text>}
          </View>
          {mine.length === 0 && <Text style={s.empty}>No symposia yet. Pick a featured question or start your own — they’ll be kept here.</Text>}
          {shownMine.map((m) => {
            const d = new Date(m.createdAt);
            return (
              <Pressable
                key={m.id}
                accessibilityRole="button"
                accessibilityLabel={`${m.question}, ${STATUS_LABEL(m)}`}
                onPress={() => router.push({ pathname: m.status === 'ended' ? '/symposium/summary/[id]' : '/symposium/[id]', params: { id: m.id } })}
                style={({ pressed }) => [s.mineCard, pressed && { opacity: 0.85 }]}>
                <View style={s.date}>
                  <Text style={s.month}>{d.toLocaleDateString([], { month: 'short' })}</Text>
                  <Text style={s.day}>{d.getDate()}</Text>
                </View>
                <View style={s.vr} />
                <Stack ids={m.members} size={30} />
                <View style={{ flex: 1 }}>
                  <Text style={s.mineQ} numberOfLines={2}>{m.question}</Text>
                  <Text style={s.mineSub} numberOfLines={1}>{m.members.length > 2 ? `Roundtable · ${m.members.length} philosophers` : vsNames(m.members)}</Text>
                </View>
                <View style={s.status}>
                  <Text style={s.statusText}>{STATUS_LABEL(m)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {sheet && !picking && (
        <Sheet onClose={() => setSheet(false)}>
          <Text style={s.sheetTitle}>New symposium</Text>
          <Text style={s.label}>The question</Text>
          <TextInput
            value={question}
            onChangeText={setQuestion}
            placeholder="What should they argue about?"
            placeholderTextColor="rgba(255,255,255,0.3)"
            accessibilityLabel="The question"
            maxLength={140}
            style={s.serifInput}
          />
          <Text style={s.label}>Who debates</Text>
          <View style={s.who}>
            {members.map((id) => {
              const p = byId(id)!;
              return (
                <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Remove ${p.name}`} onPress={() => toggle(id)} style={s.whoItem}>
                  <Portrait source={p.portrait} size={54} />
                  <Text style={s.whoName} numberOfLines={1}>{p.short}</Text>
                </Pressable>
              );
            })}
            {members.length < MAX && (
              <Pressable accessibilityRole="button" accessibilityLabel="Add a philosopher" onPress={() => setPicking(true)} style={s.whoItem}>
                <View style={s.add}>
                  <PlusIcon />
                </View>
                <Text style={[s.whoName, { color: '#8A8A8A' }]}>Add</Text>
              </Pressable>
            )}
          </View>
          <Text style={s.note}>
            {members.length < 2 ? 'Choose 2 or 3 philosophers · ' : members.length === 3 ? 'Roundtable · ' : ''}4 rounds · you can ask and challenge · no winner declared
          </Text>
          <GradientButton label={starting ? 'Starting…' : 'Start the debate'} onPress={start} disabled={!question.trim() || members.length < 2 || starting} style={{ marginTop: 18 }} />
        </Sheet>
      )}

      {sheet && picking && (
        <Sheet scroll={false} onClose={() => setPicking(false)} style={{ maxHeight: '80%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={s.sheetTitle}>Who debates?</Text>
            <Text accessibilityRole="button" onPress={() => setPicking(false)} style={s.link}>Done</Text>
          </View>
          <Text style={s.note}>Pick up to {MAX}. {members.length}/{MAX} chosen.</Text>
          <ScrollView style={{ marginTop: 10 }} contentContainerStyle={{ paddingBottom: 10 }}>
            {PHILOSOPHERS.map((p) => {
              const on = members.includes(p.id);
              const full = !on && members.length >= MAX;
              return (
                <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: full }} onPress={() => toggle(p.id)} disabled={full} style={[s.pickRow, full && { opacity: 0.4 }]}>
                  <Portrait source={p.portrait} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.pickName}>{p.name}</Text>
                    <Text style={s.pickSub} numberOfLines={1}>{p.tagline}</Text>
                  </View>
                  <View style={[s.check, on && s.checkOn]}>{on && <Text style={s.checkMark}>✓</Text>}</View>
                </Pressable>
              );
            })}
          </ScrollView>
        </Sheet>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  heroBody: { position: 'absolute', left: 20, right: 20, bottom: 20 },
  heroEyebrow: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.8, color: '#E0E0E0' },
  heroTitle: { fontFamily: fonts.serif, fontSize: 21, lineHeight: 28, color: '#fff', marginTop: 8 },
  heroBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', height: 38, paddingHorizontal: 18, borderRadius: 19, backgroundColor: '#EDEDED', marginTop: 14 },
  heroBtnText: { fontFamily: fonts.medium, fontSize: 14.5, color: '#0E0E0E' },
  heroArrow: { fontFamily: fonts.medium, fontSize: 17, color: '#0E0E0E' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 30, marginBottom: 6 },
  h2: { fontFamily: fonts.medium, fontSize: 18, color: '#fff' },
  link: { fontFamily: fonts.medium, fontSize: 13, color: '#fff' },
  featRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#2A2A2A' },
  roman: { width: 28, fontFamily: fonts.serif, fontSize: 14.5, color: '#7C7C7C' },
  featQ: { fontFamily: fonts.serif, fontSize: 18, color: '#fff' },
  featMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  featSub: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 12, color: '#9A9A9A' },
  empty: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: '#8A8A8A', marginTop: 6 },
  mineCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1A1A1A', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginTop: 10 },
  date: { width: 32, alignItems: 'center' },
  month: { fontFamily: fonts.regular, fontSize: 12.5, color: '#9A9A9A' },
  day: { fontFamily: fonts.serif, fontSize: 20, color: '#BDBDBD', marginTop: 1 },
  vr: { width: 1, alignSelf: 'stretch', backgroundColor: '#2E2E2E' },
  mineQ: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 18, color: '#fff' },
  mineSub: { fontFamily: fonts.regular, fontSize: 12, color: '#9A9A9A', marginTop: 3 },
  status: { height: 22, paddingHorizontal: 10, borderRadius: 11, borderWidth: 1, borderColor: '#5A5A5A', justifyContent: 'center' },
  statusText: { fontFamily: fonts.regular, fontSize: 12, color: '#E5E5E5' },
  sheetTitle: { fontFamily: fonts.semibold, fontSize: 17.5, color: '#fff' },
  label: { fontFamily: fonts.medium, fontSize: 13.5, color: '#E5E5E5', marginTop: 16, marginBottom: 8 },
  serifInput: { height: 48, borderRadius: 12, backgroundColor: '#262626', paddingHorizontal: 16, color: '#fff', fontFamily: fonts.serif, fontSize: 17, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  who: { flexDirection: 'row', gap: 12 },
  whoItem: { width: 58, alignItems: 'center' },
  whoName: { fontFamily: fonts.regular, fontSize: 12.5, color: '#E5E5E5', marginTop: 6 },
  add: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, borderStyle: 'dashed', borderColor: '#5A5A5A', alignItems: 'center', justifyContent: 'center' },
  note: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A', marginTop: 12 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  pickName: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff' },
  pickSub: { fontFamily: fonts.regular, fontSize: 12, color: '#9A9A9A', marginTop: 2 },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#5A5A5A', alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: '#EDEDED', borderColor: '#EDEDED' },
  checkMark: { fontFamily: fonts.bold, fontSize: 13.5, color: '#0E0E0E' },
});

