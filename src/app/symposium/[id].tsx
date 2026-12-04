// The Symposium — Live (Figma 45:63835) with "Challenge an argument" (46:65423).
// Four rounds (Opening statements, Arguments, Rebuttals, Closing statements). The philosophers speak
// one at a time; you can ask both a question (answered after the round) or challenge an argument
// (answered now). No winner is declared; after round IV comes the neutral summary.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { AITag, ErrorCard, Eyebrow, Preparing, SIDE_COLORS, Sheet, SourceLine } from '@/components/dialogue';
import { SendInput } from '@/components/send-input';
import { BackCircle, GradientButton } from '@/components/figma';
import { DotGrid, Portrait } from '@/components/ui';
import { SCHOOL, byId } from '@/data/philosophers';
import { newId } from '@/lib/chat';

import {
  errorText,
  formatOf,
  ROMAN,
  ROUND_NAMES,
  saveSession,
  symposiumChallengeStep,
  symposiumStep,
  useSession,
  type Speech,
  type Symposium,
} from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

const inFlight = new Set<string>();
const OBJECTIONS = ['Define your terms', 'Show me the source', 'What about a counterexample?', 'That ignores the other side'];
const VERB: Record<Speech['kind'], string> = {
  Opening: 'an opening statement',
  Argument: 'an argument',
  Counterargument: 'a counterargument',
  Rebuttal: 'a rebuttal',
  Closing: 'a closing statement',
  Answer: 'an answer',
  Response: 'a response',
};

/** Who speaks next, and what kind of speech (for the "is preparing…" line). */
function nextUp(s: Symposium): { id: string; kind: Speech['kind'] } | null {
  const ch = s.audience.find((a) => a.type === 'challenge' && !a.answered);
  if (ch) {
    const done = s.speeches.filter((x) => x.toChallenge === ch.id).map((x) => x.speaker);
    const order = [ch.target!, ...s.members.filter((m) => m !== ch.target)];
    const id = order.find((m) => !done.includes(m));
    return id ? { id, kind: 'Response' } : null;
  }
  if (s.roundDone) return null;
  const inRound = s.speeches.filter((x) => x.round === s.round && x.kind !== 'Answer' && x.kind !== 'Response');
  if (inRound.length < s.members.length) {
    const kinds: Record<number, [Speech['kind'], Speech['kind']]> = { 1: ['Opening', 'Opening'], 2: ['Argument', 'Counterargument'], 3: ['Rebuttal', 'Rebuttal'], 4: ['Closing', 'Closing'] };
    return { id: s.members[inRound.length], kind: inRound.length ? kinds[s.round][1] : kinds[s.round][0] };
  }
  const q = s.audience.find((a) => a.type === 'ask' && !a.answered);
  if (q) {
    const answered = s.speeches.filter((x) => x.kind === 'Answer' && x.toChallenge === q.id).map((x) => x.speaker);
    const id = s.members.find((m) => !answered.includes(m));
    return id ? { id, kind: 'Answer' } : null;
  }
  return null;
}

function ActionIcon({ kind }: { kind: 'ask' | 'challenge' | 'next' | 'save' | 'saved' | 'summary' }) {
  const p = { stroke: '#E6E6E6', strokeWidth: 1.3, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18">
      {kind === 'ask' && (
        <>
          <Circle cx={9} cy={9} r={7} {...p} />
          <Path d="M7.2 7.2a1.9 1.9 0 113.3 1.2c-.6.5-1.5.9-1.5 1.8M9 12.6v.1" {...p} />
        </>
      )}
      {kind === 'challenge' && <Path d="M4 14L14 4M10 4h4v4M8 14H4v-4" {...p} />}
      {kind === 'next' && <Path d="M5 4l7 5-7 5V4zM13.5 4v10" {...p} />}
      {(kind === 'save' || kind === 'saved') && <Path d="M5 3h8v12l-4-3-4 3V3z" {...p} fill={kind === 'saved' ? '#E6E6E6' : 'none'} />}
      {kind === 'summary' && <Path d="M4 5h10M4 9h10M4 13h6" {...p} />}
    </Svg>
  );
}

function SpeechView({ x, color, right }: { x: Speech; color: string; right: boolean }) {
  const p = byId(x.speaker)!;
  return (
    <View style={{ alignItems: right ? 'flex-end' : 'flex-start' }}>
      <View style={[st.speechHead, right && { flexDirection: 'row-reverse' }]}>
        <Text style={st.speaker}>{p.short}</Text>
        <View style={[st.kindTag, { backgroundColor: `${color}33` }]}>
          <Text style={[st.kindText, { color: '#E8E4FF' }]}>{x.kind}</Text>
        </View>
      </View>
      <View style={[st.bubble, right ? { borderRightWidth: 2, borderRightColor: color } : { borderLeftWidth: 2, borderLeftColor: color }]}>
        <Text style={st.bubbleText}>{x.text}</Text>
        <SourceLine source={x.sources[0]} />
      </View>
    </View>
  );
}

export default function SymposiumLive() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useSession<Symposium>('symposium', id);
  const insets = useSafeAreaInsets();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [openRounds, setOpenRounds] = useState<number[]>([]);
  const [sheet, setSheet] = useState<'ask' | 'challenge' | null>(null);
  const [askText, setAskText] = useState('');
  const [target, setTarget] = useState<string | null>(null);
  const [objection, setObjection] = useState('');
  const [objectionText, setObjectionText] = useState('');

  // Play the debate: one speech at a time while it's live.
  useEffect(() => {
    if (!s || s.status !== 'live' || error || inFlight.has(s.id)) return;
    const ch = s.audience.find((a) => a.type === 'challenge' && !a.answered);
    const job = ch ? symposiumChallengeStep(s, ch.id) : !s.roundDone ? symposiumStep(s) : null;
    if (!job) return;
    inFlight.add(s.id);
    job
      .catch((e) => setError(errorText(e, 'speech')))
      .finally(() => {
        inFlight.delete(s.id);
        setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
      });
  }, [s, error, attempt]);

  if (s === undefined) return <View style={st.screen} />;
  if (s === null) {
    return (
      <View style={[st.screen, { paddingTop: insets.top + 14, paddingHorizontal: 22 }]}>
        <BackCircle />
        <Text style={st.missing}>This symposium is no longer on this phone.</Text>
      </View>
    );
  }

  const up = s.status === 'live' && !error ? nextUp(s) : null;
  const lastRound = s.round >= 4;
  const canAdvance = s.roundDone && !up;
  const colorOf = (pid: string) => SIDE_COLORS[Math.max(0, s.members.indexOf(pid)) % SIDE_COLORS.length];
  const sideOf = (pid: string) => (s.members.length === 2 && s.members.indexOf(pid) === 1 ? 'right' : 'left');

  async function next() {
    if (!s || !canAdvance) return;
    if (lastRound) {
      await saveSession({ ...s, status: 'ended', endedAt: Date.now() });
      router.replace({ pathname: '/symposium/summary/[id]', params: { id: s.id } });
      return;
    }
    await saveSession({ ...s, round: s.round + 1, roundDone: false });
  }

  async function pause() {
    if (!s) return;
    await saveSession({ ...s, status: s.status === 'paused' ? 'live' : 'paused' });
    if (s.status !== 'paused') router.back();
  }

  async function sendAsk() {
    const t = askText.trim();
    if (!t || !s) return;
    setAskText('');
    setSheet(null);
    await saveSession({
      ...s,
      status: 'live',
      roundDone: false,
      audience: [...s.audience, { id: newId(), type: 'ask', text: t, round: s.round, answered: false, at: Date.now() }],
    });
  }

  function openChallenge() {
    const last = [...s!.speeches].reverse().find((x) => x.kind !== 'Answer');
    setTarget(last?.speaker ?? s!.members[0]);
    setObjection('');
    setObjectionText('');
    setSheet('challenge');
  }

  async function sendChallenge() {
    const t = [objection, objectionText.trim()].filter(Boolean).join(' — ');
    if (!t || !s || !target) return;
    setSheet(null);
    await saveSession({ ...s, status: 'live', audience: [...s.audience, { id: newId(), type: 'challenge', text: t, target, round: s.round, answered: false, at: Date.now() }] });
  }

  const challenged = target ? [...s.speeches].reverse().find((x) => x.speaker === target && x.kind !== 'Answer') : undefined;
  const tp = target ? byId(target) : undefined;

  // Build the stream for the current round: speeches and audience items in time order.
  const current = [
    ...s.speeches.filter((x) => x.round === s.round).map((x) => ({ at: x.at, speech: x })),
    ...s.audience.filter((a) => a.round === s.round).map((a) => ({ at: a.at, audience: a })),
  ].sort((a, b) => a.at - b.at);

  return (
    <View style={st.screen}>
      <DotGrid />
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 22 }}>
        <View style={st.header}>
          <BackCircle />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={st.title}>The Symposium</Text>
            <Text style={st.sub}>
              {formatOf(s.members)} · Round {ROMAN[s.round - 1]} of IV{s.status === 'paused' ? ' · Paused' : ''}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={s.status === 'paused' ? 'Resume' : 'Pause'} onPress={pause} style={st.pause}>
            <Svg width={12} height={12} viewBox="0 0 12 12">
              {s.status === 'paused' ? <Path d="M3 2l7 4-7 4V2z" fill="#E6E6E6" /> : <Path d="M3.5 2v8M8.5 2v8" stroke="#E6E6E6" strokeWidth={1.8} strokeLinecap="round" />}
            </Svg>
          </Pressable>
        </View>
        <Text style={st.question}>{s.question}</Text>
        <View style={st.speakers}>
          {s.members.map((m, i) => {
            const p = byId(m)!;
            const right = s.members.length === 2 && i === 1;
            return (
              <View key={m} style={[st.spk, right && { flexDirection: 'row-reverse' }, { [right ? 'borderRightColor' : 'borderLeftColor']: SIDE_COLORS[i], [right ? 'borderRightWidth' : 'borderLeftWidth']: 2 }]}>
                <Portrait source={p.portrait} size={32} />
                <View style={{ alignItems: right ? 'flex-end' : 'flex-start', flexShrink: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Text style={st.spkName} numberOfLines={1}>{p.short}</Text>
                    <AITag />
                  </View>
                  <Text style={st.spkSchool} numberOfLines={1}>{SCHOOL[m]}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 12, paddingBottom: 24, gap: 14 }}>
        {Array.from({ length: s.round - 1 }).map((_, i) => {
          const n = i + 1;
          const items = s.speeches.filter((x) => x.round === n);
          const open = openRounds.includes(n);
          return (
            <View key={n}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpenRounds((o) => (open ? o.filter((x) => x !== n) : [...o, n]))} style={st.prev}>
                <Text style={st.prevTitle}>{ROMAN[i]} · {ROUND_NAMES[i]}</Text>
                <Text style={st.prevCount}>{items.length} statement{items.length === 1 ? '' : 's'}</Text>
                <View style={{ flex: 1 }} />
                <Text style={st.prevRead}>{open ? 'Hide' : 'Read'}</Text>
              </Pressable>
              {open && (
                <View style={{ gap: 14, marginTop: 14 }}>
                  {items.map((x) => (
                    <SpeechView key={x.id} x={x} color={colorOf(x.speaker)} right={sideOf(x.speaker) === 'right'} />
                  ))}
                </View>
              )}
            </View>
          );
        })}

        <View style={st.roundDivider}>
          <View style={st.line} />
          <Eyebrow style={{ color: '#9A9A9A' }}>{ROMAN[s.round - 1]} · {ROUND_NAMES[s.round - 1]}</Eyebrow>
          <View style={st.line} />
        </View>

        {current.map((item) =>
          'speech' in item && item.speech ? (
            <SpeechView key={item.speech.id} x={item.speech} color={colorOf(item.speech.speaker)} right={sideOf(item.speech.speaker) === 'right'} />
          ) : 'audience' in item && item.audience ? (
            <View key={item.audience.id} style={{ alignItems: 'flex-end' }}>
              <View style={st.mine}>
                <Text style={st.mineText}>{item.audience.text}</Text>
              </View>
              <Text style={st.mineNote}>
                {item.audience.type === 'ask'
                  ? `You asked ${s.members.length > 2 ? 'everyone' : 'both'} · ${item.audience.answered ? 'answered' : 'answers after this round'}`
                  : `You challenged ${byId(item.audience.target!)?.short} · ${item.audience.answered ? 'answered' : 'they respond now'}`}
              </Text>
            </View>
          ) : null,
        )}

        {up && <Preparing id={up.id} text={`${byId(up.id)?.short} is preparing ${VERB[up.kind]}…`} />}
        {!!error && (
          <ErrorCard
            text={error}
            onRetry={() => {
              setError('');
              setAttempt((n) => n + 1);
            }}
          />
        )}
        {s.status === 'paused' && (
          <View style={st.paused}>
            <Text style={st.pausedText}>Paused. Nothing more will be said until you resume.</Text>
            <GradientButton label="Resume" onPress={pause} style={{ marginTop: 12 }} />
          </View>
        )}
        {canAdvance && s.status === 'live' && (
          <Text style={st.turnNote}>{lastRound ? 'The closing statements are in. Tap Summary to see where they stand.' : `Round ${ROMAN[s.round - 1]} is over. Ask, challenge, or go to the next round.`}</Text>
        )}
      </ScrollView>

      <View style={[st.actions, { paddingBottom: insets.bottom + 14 }]}>
        {(
          [
            { k: 'ask', label: 'Ask', on: () => setSheet('ask'), disabled: s.status !== 'live' },
            { k: 'challenge', label: 'Challenge', on: openChallenge, disabled: !s.speeches.length || s.status !== 'live' },
            { k: lastRound ? 'summary' : 'next', label: lastRound ? 'Summary' : 'Next round', on: next, disabled: !canAdvance || s.status !== 'live' },
            { k: s.saved ? 'saved' : 'save', label: s.saved ? 'Saved' : 'Save', on: () => saveSession({ ...s, saved: !s.saved }), disabled: false },
          ] as const
        ).map((a) => (
          <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={a.on} disabled={a.disabled} style={[st.action, a.disabled && { opacity: 0.35 }]}>
            <View style={st.actionCircle}>
              <ActionIcon kind={a.k} />
            </View>
            <Text style={st.actionLabel}>{a.label}</Text>
          </Pressable>
        ))}
      </View>

      {sheet === 'ask' && (
        <Sheet onClose={() => setSheet(null)}>
          <Eyebrow>Ask {s.members.length > 2 ? 'everyone' : 'both'}</Eyebrow>
          <Text style={st.sheetTitle}>Your question for the symposium</Text>
          <SendInput
            value={askText}
            onChangeText={setAskText}
            placeholder="e.g. Can a person in chains still be happy?"
            placeholderTextColor="rgba(255,255,255,0.3)"
            accessibilityLabel="Your question"
            multiline
            onSend={sendAsk}
            maxLength={240}
            style={st.textBox}
          />
          <Text style={st.note}>{s.roundDone ? 'They answer now.' : 'They answer after this round.'}</Text>
          <GradientButton label="Ask" onPress={sendAsk} disabled={!askText.trim()} style={{ marginTop: 16 }} />
        </Sheet>
      )}

      {sheet === 'challenge' && tp && (
        <Sheet onClose={() => setSheet(null)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Portrait source={tp.portrait} size={36} />
            <View>
              <Eyebrow>Challenge an argument</Eyebrow>
              <Text style={st.challengeName}>{tp.name}</Text>
            </View>
          </View>
          {s.members.length > 1 && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {s.members.map((m) => (
                <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: m === target }} onPress={() => setTarget(m)} style={[st.tchip, m === target && st.tchipOn]}>
                  <Text style={[st.tchipText, m === target && { color: '#0E0E0E' }]}>{byId(m)?.short}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {challenged && (
            <View style={[st.challenged, { borderLeftColor: colorOf(target!) }]}>
              <Eyebrow>{challenged.kind}</Eyebrow>
              <Text style={st.challengedText} numberOfLines={3}>“{challenged.text}”</Text>
            </View>
          )}
          <Text style={st.objLabel}>What’s your objection?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {OBJECTIONS.map((o) => (
              <Pressable key={o} accessibilityRole="button" accessibilityState={{ selected: objection === o }} onPress={() => setObjection(objection === o ? '' : o)} style={[st.tchip, objection === o && st.tchipOn]}>
                <Text style={[st.tchipText, objection === o && { color: '#0E0E0E' }]}>{o}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={objectionText}
            onChangeText={setObjectionText}
            placeholder="Say it in your own words…"
            placeholderTextColor="rgba(255,255,255,0.3)"
            accessibilityLabel="Your objection"
            multiline
            maxLength={300}
            style={[st.textBox, { marginTop: 12 }]}
          />
          <Text style={st.note}>{s.members.length > 2 ? 'Everyone will respond.' : 'Both philosophers will respond.'} You can challenge again after.</Text>
          <GradientButton label="Send challenge" onPress={sendChallenge} disabled={!objection && !objectionText.trim()} style={{ marginTop: 14 }} />
        </Sheet>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  missing: { fontFamily: fonts.regular, fontSize: 14.5, color: colors.textSecondary, marginTop: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: fonts.medium, fontSize: 17, color: '#fff' },
  sub: { fontFamily: fonts.regular, fontSize: 12.5, color: '#9A9A9A', marginTop: 3 },
  pause: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#1E1E1E', alignItems: 'center', justifyContent: 'center' },
  question: { fontFamily: fonts.serif, fontSize: 23, lineHeight: 29, color: '#fff', textAlign: 'center', marginTop: 16 },
  speakers: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 14 },
  spk: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  spkName: { fontFamily: fonts.semibold, fontSize: 14, color: '#fff', flexShrink: 1 },
  spkSchool: { fontFamily: fonts.regular, fontSize: 12, color: '#9A9A9A', marginTop: 2 },
  prev: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#1C1C1C', borderRadius: 12, paddingHorizontal: 14, height: 36 },
  prevTitle: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
  prevCount: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A' },
  prevRead: { fontFamily: fonts.semibold, fontSize: 13, color: '#fff' },
  roundDivider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  line: { flex: 1, height: 1, backgroundColor: '#2E2E2E' },
  speechHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  speaker: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff' },
  kindTag: { borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2 },
  kindText: { fontFamily: fonts.medium, fontSize: 12 },
  bubble: { maxWidth: '88%', backgroundColor: '#1C1C1C', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  bubbleText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: '#EDEDED' },
  mine: { maxWidth: '75%', backgroundColor: '#EDEDED', borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  mineText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: '#0E0E0E' },
  mineNote: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A', marginTop: 6 },
  paused: { backgroundColor: '#161616', borderRadius: 14, borderWidth: 1, borderColor: '#2A2A2A', padding: 14 },
  pausedText: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.textSecondary },
  turnNote: { fontFamily: fonts.italic, fontSize: 13, color: '#9A9A9A', textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 12, paddingHorizontal: 18, backgroundColor: colors.background },
  action: { alignItems: 'center', width: 76 },
  actionCircle: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#1E1E1E', alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontFamily: fonts.regular, fontSize: 12.5, color: '#E5E5E5', marginTop: 8 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 18, color: '#fff', marginTop: 4 },
  textBox: { minHeight: 56, maxHeight: 130, borderRadius: 14, backgroundColor: '#262626', paddingHorizontal: 16, paddingVertical: 12, marginTop: 12, color: '#fff', fontFamily: fonts.regular, fontSize: 14.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  note: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A', marginTop: 10 },
  challengeName: { fontFamily: fonts.serif, fontSize: 18, color: '#fff', marginTop: 2 },
  tchip: { minHeight: 34, paddingHorizontal: 15, paddingVertical: 7, borderRadius: 17, borderWidth: 1, borderColor: '#3A3A3A', backgroundColor: '#141414', justifyContent: 'center' },
  tchipOn: { backgroundColor: '#EBEBEB', borderColor: '#EBEBEB' },
  tchipText: { fontFamily: fonts.regular, fontSize: 14, color: '#fff' },
  challenged: { borderLeftWidth: 2, paddingLeft: 14, marginTop: 16 },
  challengedText: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 24, color: '#EDEDED', marginTop: 6 },
  objLabel: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff', marginTop: 18, marginBottom: 10 },
});
