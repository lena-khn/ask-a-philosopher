// Mentor mode — matches Figma "Mentor — Session" (43:51142).
// The philosopher asks one question at a time (about 5); you answer; then a private Reflection.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { AITag, ErrorCard, Eyebrow, Preparing } from '@/components/dialogue';
import { SendInput } from '@/components/send-input';
import { BackCircle, GradientButton } from '@/components/figma';
import { SkeletonLines } from '@/components/skeleton';
import { DotGrid, Portrait } from '@/components/ui';
import { byId } from '@/data/philosophers';

import { errorText, mentorNext, ROMAN, saveSession, useSession, type MentorSession } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

const TARGET = 5;
const inFlight = new Set<string>();

function BulbIcon() {
  return (
    <Svg width={13} height={14} viewBox="0 0 13 14">
      <Path d="M4.6 10.2h3.8M5 12.3h3M6.5 1.3a4 4 0 00-2.3 7.3c.4.3.5.7.5 1.1v.5h3.6v-.5c0-.4.2-.8.5-1.1a4 4 0 00-2.3-7.3z" stroke="#E6E6E6" strokeWidth={1} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function UpIcon() {
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14">
      <Path d="M7 12V2.5M3 6.3L7 2.3l4 4" stroke="#0E0E0E" strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export default function MentorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useSession<MentorSession>('mentor', id);
  const insets = useSafeAreaInsets();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [hintIdx, setHintIdx] = useState(0);
  const [showEarlier, setShowEarlier] = useState(false);
  const [waiting, setWaiting] = useState(false);

  const current = s?.steps.at(-1);
  const needQuestion = !!s && !s.done && (!current || !!current.answer);

  // Ask for the next question whenever the last one has been answered (or none was asked yet).
  useEffect(() => {
    if (!s || !needQuestion || error || inFlight.has(s.id)) return;
    inFlight.add(s.id);
    mentorNext(s)
      .then(() => setHintIdx(0))
      .catch((e) => setError(errorText(e, 'question')))
      .finally(() => {
        inFlight.delete(s.id);
        setWaiting(false);
      });
  }, [s, needQuestion, error, attempt]);

  if (s === undefined) return <View style={st.screen} />;
  if (s === null) {
    return (
      <View style={[st.screen, { paddingTop: insets.top + 14, paddingHorizontal: 22 }]}>
        <BackCircle />
        <Text style={st.missing}>This session is no longer on this phone.</Text>
      </View>
    );
  }
  const p = byId(s.philosopherId)!;
  const asked = s.steps.length;
  const earlier = s.steps.filter((x) => x.answer && x !== current);
  const loading = needQuestion && !error;
  const finished = s.done && !!current?.answer;

  async function answer(t: string) {
    const a = t.trim();
    if (!a || !s || !current || current.answer || loading) return;
    setText('');
    setWaiting(true);
    const steps = s.steps.map((x, i) => (i === s.steps.length - 1 ? { ...x, answer: a } : x));
    await saveSession({ ...s, steps });
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
  }

  function finish() {
    router.replace({ pathname: '/mentor/reflection/[id]', params: { id: s!.id } });
  }

  const lastAnswer = [...s.steps].reverse().find((x) => x.answer)?.answer;
  const hint = current?.hints[Math.min(hintIdx, Math.max(0, (current?.hints.length ?? 1) - 1))];

  return (
    <KeyboardAvoidingView style={st.screen} behavior="padding">
      <DotGrid />
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 22 }}>
        <View style={st.header}>
          <BackCircle />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={st.name}>{p.short}</Text>
            <Text style={st.sub}>Mentor mode · Question {Math.max(1, asked)} of ~{Math.max(TARGET, asked)}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={finish} disabled={!earlier.length && !current?.answer} style={[st.finish, !earlier.length && !current?.answer && { opacity: 0.4 }]}>
            <Text style={st.finishText}>Finish</Text>
          </Pressable>
        </View>
        <View style={st.progress}>
          {Array.from({ length: Math.max(TARGET, asked) }).map((_, i) => (
            <View key={i} style={[st.seg, i < asked && { backgroundColor: i === asked - 1 && !current?.answer ? '#EDEDED' : '#BDBDBD' }]} />
          ))}
        </View>
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 18, paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
        <View style={st.belief}>
          <Eyebrow>Your starting belief</Eyebrow>
          <Text style={st.beliefText}>“{s.belief}”</Text>
        </View>

        {s.assumptions.length > 0 && (
          <>
            <Eyebrow style={{ marginTop: 18 }}>Assumptions found</Eyebrow>
            <View style={st.assumptions}>
              {s.assumptions.map((a, i) => (
                <View key={a} style={st.assumption}>
                  <Text style={st.assumptionText}>{ROMAN[i]} · {a}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {earlier.length > 0 && (
          <View style={st.earlier}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showEarlier }} onPress={() => setShowEarlier((v) => !v)} style={st.earlierRow}>
              <Text style={st.earlierText}>Earlier: {earlier.length} question{earlier.length > 1 ? 's' : ''} and your answers</Text>
              <Text style={st.view}>{showEarlier ? 'Hide' : 'View'}</Text>
            </Pressable>
            {showEarlier &&
              earlier.map((x, i) => (
                <View key={i} style={st.earlierItem}>
                  <Text style={st.earlierQ}>{ROMAN[i]}. {x.question}</Text>
                  <Text style={st.earlierA}>{x.answer}</Text>
                </View>
              ))}
          </View>
        )}

        {!!lastAnswer && (
          <View style={st.mine}>
            <Text style={st.mineText}>{lastAnswer}</Text>
          </View>
        )}

        {current && !current.answer && (
          <>
            <View style={st.asksRow}>
              <Portrait source={p.portrait} size={30} />
              <Text style={st.asks}>{p.short} asks</Text>
              <AITag />
            </View>
            <Text style={st.question}>{current.question}</Text>
            {!!hint && (
              <View style={st.hint}>
                <BulbIcon />
                <View style={{ flex: 1 }}>
                  <Text style={st.hintTitle}>Hint</Text>
                  <Text style={st.hintText}>{hint}</Text>
                </View>
              </View>
            )}
          </>
        )}

        {loading && (
          <View style={{ marginTop: 26, gap: 14 }}>
            <Preparing id={p.id} text={asked ? `${p.short} is thinking about your answer…` : `${p.short} is reading your belief…`} />
            {!asked && <SkeletonLines lines={3} />}
          </View>
        )}
        {!!error && (
          <View style={{ marginTop: 20 }}>
            <ErrorCard
              text={error}
              onRetry={() => {
                setError('');
                setAttempt((n) => n + 1);
              }}
            />
          </View>
        )}

        {finished && (
          <View style={st.doneCard}>
            <Text style={st.doneTitle}>You’ve reached a clearer view.</Text>
            <Text style={st.doneText}>See what you discovered — where you began, where you arrived, and the assumptions you examined.</Text>
            <GradientButton label="See your reflection" onPress={finish} style={{ marginTop: 14 }} />
          </View>
        )}
      </ScrollView>

      {!finished && (
        <View style={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 14 }}>
          <Text style={st.noRight}>There is no right answer here – only a clearer one.</Text>
          <View style={st.inputCard}>
            <SendInput
              value={text}
              onChangeText={setText}
              placeholder="Take your time. Your answer…"
              placeholderTextColor="rgba(255,255,255,0.32)"
              accessibilityLabel="Your answer"
              multiline
              onSend={() => answer(text)}
              editable={!!current && !current.answer && !waiting}
              style={st.inputText}
            />
            <View style={st.inputBottom}>
              <Pressable accessibilityRole="button" onPress={() => answer('I’m not sure.')} disabled={!current || !!current.answer} style={st.smallChip}>
                <Text style={st.smallChipText}>I’m not sure</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setHintIdx((i) => (i + 1) % Math.max(1, current?.hints.length ?? 1))}
                disabled={!current || (current.hints.length ?? 0) < 2}
                style={[st.smallChip, (!current || (current.hints.length ?? 0) < 2) && { opacity: 0.4 }]}>
                <Text style={st.smallChipText}>Another hint</Text>
              </Pressable>
              <View style={{ flex: 1 }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Send answer" onPress={() => answer(text)} disabled={!text.trim() || !current || !!current.answer} style={[st.send, (!text.trim() || !current || !!current.answer) && { opacity: 0.4 }]}>
                <UpIcon />
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  missing: { fontFamily: fonts.regular, fontSize: 14.5, color: colors.textSecondary, marginTop: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontFamily: fonts.medium, fontSize: 17, color: '#fff' },
  sub: { fontFamily: fonts.regular, fontSize: 12.5, color: '#9A9A9A', marginTop: 3 },
  finish: { height: 34, paddingHorizontal: 15, borderRadius: 17, backgroundColor: '#1E1E1E', justifyContent: 'center' },
  finishText: { fontFamily: fonts.medium, fontSize: 14, color: '#fff' },
  progress: { flexDirection: 'row', gap: 6, marginTop: 14 },
  seg: { flex: 1, height: 2, borderRadius: 1, backgroundColor: '#3A3A3A' },
  belief: { borderLeftWidth: 2, borderLeftColor: '#5A5A5A', paddingLeft: 14 },
  beliefText: { fontFamily: fonts.serif, fontSize: 16, lineHeight: 22, color: '#EDEDED', marginTop: 4 },
  assumptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  assumption: { height: 25, paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, borderColor: '#4A4A4A', justifyContent: 'center' },
  assumptionText: { fontFamily: fonts.regular, fontSize: 12, color: '#E5E5E5' },
  earlier: { marginTop: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#2A2A2A' },
  earlierRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  earlierText: { fontFamily: fonts.regular, fontSize: 12.5, color: '#A0A0A0' },
  view: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#fff' },
  earlierItem: { paddingBottom: 12 },
  earlierQ: { fontFamily: fonts.serif, fontSize: 15, lineHeight: 21, color: '#D8D8D8' },
  earlierA: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: '#9A9A9A', marginTop: 4 },
  mine: { alignSelf: 'flex-end', maxWidth: '68%', backgroundColor: '#EDEDED', borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10, marginTop: 16 },
  mineText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, color: '#0E0E0E' },
  asksRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
  asks: { fontFamily: fonts.semibold, fontSize: 14, color: '#fff' },
  question: { fontFamily: fonts.serif, fontSize: 21, lineHeight: 29, color: '#fff', marginTop: 14 },
  hint: { flexDirection: 'row', gap: 10, backgroundColor: '#1C1C1C', borderRadius: 14, padding: 14, marginTop: 16 },
  hintTitle: { fontFamily: fonts.semibold, fontSize: 13, color: '#fff' },
  hintText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginTop: 3 },
  doneCard: { marginTop: 24, backgroundColor: '#161616', borderRadius: 16, borderWidth: 1, borderColor: '#2A2A2A', padding: 16 },
  doneTitle: { fontFamily: fonts.serif, fontSize: 18, color: '#fff' },
  doneText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, marginTop: 6 },
  noRight: { fontFamily: fonts.serif, fontSize: 13.5, color: '#7C7C7C', textAlign: 'center', marginBottom: 12 },
  inputCard: { backgroundColor: '#1E1E1E', borderRadius: 20, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  inputText: { minHeight: 26, maxHeight: 120, color: '#fff', fontFamily: fonts.regular, fontSize: 14.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  inputBottom: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  smallChip: { height: 25, paddingHorizontal: 11, borderRadius: 13, borderWidth: 1, borderColor: '#4A4A4A', justifyContent: 'center' },
  smallChipText: { fontFamily: fonts.regular, fontSize: 12.5, color: '#E5E5E5' },
  send: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#EDEDED', alignItems: 'center', justifyContent: 'center' },
});
