// Debate me — matches Figma "Private — Debate me (vs Nietzsche)" (87:127436).
// You argue one side, the philosopher argues the other, for 3 rounds; then a neutral summary.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { SendInput } from '@/components/send-input';
import { AITag, ErrorCard, LockIcon, PlusIcon, Preparing, SendIcon, Sheet, SourceLine } from '@/components/dialogue';
import { BackCircle, GradientButton } from '@/components/figma';
import { Portrait } from '@/components/ui';
import { byId } from '@/data/philosophers';
import { useProfile } from '@/lib/profile';

import { debateReply, debateRound, errorText, saveSession, useSession, type DebateSession } from '@/lib/sessions';
import { useAuth } from '@/state/auth';
import { colors, fonts } from '@/theme/tokens';

export default function DebateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useSession<DebateSession>('debate', id);
  const insets = useSafeAreaInsets();
  const profile = useProfile();
  const { session } = useAuth();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [menu, setMenu] = useState(false);

  if (s === undefined) return <View style={st.screen} />;
  if (s === null) {
    return (
      <View style={[st.screen, { paddingTop: insets.top + 14, paddingHorizontal: 22 }]}>
        <BackCircle />
        <Text style={st.missing}>This debate is no longer on this phone.</Text>
      </View>
    );
  }
  const p = byId(s.philosopherId)!;
  const replies = s.turns.filter((t) => t.role === 'assistant').length;
  const round = debateRound(s);
  const over = replies >= s.rounds;
  const lastIsUser = s.turns.at(-1)?.role === 'user';
  const myName = profile.name || session?.user.email?.split('@')[0] || 'You';

  async function getReply(cur: DebateSession) {
    setBusy(true);
    setError('');
    try {
      await debateReply(cur);
    } catch (e) {
      setError(errorText(e, 'argument'));
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    }
  }

  async function send() {
    const t = text.trim();
    if (!t || busy || over || !s) return;
    setText('');
    setShowHint(false);
    const next = await saveSession({ ...s, userSide: s.userSide || t.slice(0, 60), turns: [...s.turns, { role: 'user' as const, text: t, at: Date.now() }] });
    getReply(next);
  }

  function concede() {
    setMenu(false);
    setText('I concede this point: ');
    setTimeout(() => input.current?.focus(), 50);
  }

  function end() {
    setMenu(false);
    router.replace({ pathname: '/debate/summary/[id]', params: { id: s!.id } });
  }

  const prompt = busy
    ? null
    : over
      ? 'That was the last round — see what you both argued'
      : !s.turns.length
        ? 'Your turn — make your opening argument'
        : lastIsUser
          ? null
          : 'Your turn — make your counterargument';

  return (
    <KeyboardAvoidingView style={st.screen} behavior="padding">
      <View style={[st.header, { paddingTop: insets.top + 10 }]}>
        <View style={{ position: 'absolute', left: 22, top: insets.top + 10 }}>
          <BackCircle />
        </View>
        <Text style={st.title}>Debate me</Text>
        <View style={st.subRow}>
          <LockIcon />
          <Text style={st.sub}>Private · Round {round} of {s.rounds}</Text>
        </View>
      </View>

      <View style={st.versus}>
        <View style={st.side}>
          <Avatar url={profile.avatarUrl} name={myName} size={32} />
          <View style={{ flexShrink: 1 }}>
            <Text style={st.sideName}>You</Text>
            <Text style={st.sideStance} numberOfLines={1}>{s.userSide || 'Your view'}</Text>
          </View>
        </View>
        <Text style={st.vs}>vs.</Text>
        <View style={[st.side, { flex: p.short.length > 9 ? 1.35 : 1, justifyContent: 'flex-end' }]}>
          <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
              <Text style={[st.sideName, { flexShrink: 1 }]} numberOfLines={1}>{p.short}</Text>
              <AITag />
            </View>
            <Text style={st.sideStance} numberOfLines={1}>{s.theirSide || 'Takes the other side'}</Text>
          </View>
          <Portrait source={p.portrait} size={32} />
        </View>
      </View>

      <View style={st.question}>
        <Text style={st.qLabel}>THE QUESTION</Text>
        <Text style={st.qText}>{s.question}</Text>
      </View>

      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 16, paddingBottom: 12, gap: 14, flexGrow: 1, justifyContent: 'flex-end' }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {s.turns.map((t, i) =>
          t.role === 'user' ? (
            <View key={i} style={st.mine}>
              <Text style={st.mineText}>{t.text}</Text>
            </View>
          ) : (
            <View key={i}>
              <View style={st.theirsRow}>
                <Portrait source={p.portrait} size={26} />
                <View style={st.theirs}>
                  <Text style={st.theirsText}>{t.text}</Text>
                </View>
              </View>
              <SourceLine source={t.sources?.[0]} style={{ marginLeft: 34, marginTop: 6 }} />
            </View>
          ),
        )}
        {busy && <Preparing id={p.id} text={`${p.short} is preparing a counterargument…`} />}
        {!!error && <ErrorCard text={error} onRetry={lastIsUser ? () => getReply(s) : undefined} />}
        {!!prompt && <Text style={st.turn}>{prompt}</Text>}
        {showHint && (
          <View style={st.hint}>
            <Text style={st.hintTitle}>Hint</Text>
            <Text style={st.hintText}>{s.hint || `Lead with your strongest reason and one concrete example — then say why ${p.short}'s view can't explain it.`}</Text>
          </View>
        )}
      </ScrollView>

      <View style={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 14 }}>
        {over ? (
          <GradientButton label="End & summarise" onPress={end} />
        ) : (
          <>
            <View style={st.chips}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: showHint }} onPress={() => setShowHint((v) => !v)} style={[st.chip, showHint && st.chipOn]}>
                <Text style={[st.chipText, showHint && { color: '#0E0E0E' }]}>Hint</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={concede} disabled={!s.turns.length} style={[st.chip, !s.turns.length && { opacity: 0.4 }]}>
                <Text style={st.chipText}>Concede a point</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={end} disabled={replies === 0} style={[st.chip, replies === 0 && { opacity: 0.4 }]}>
                <Text style={st.chipText}>End & summarise</Text>
              </Pressable>
            </View>
            <View style={st.inputRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={() => setMenu(true)} style={st.plus}>
                <PlusIcon />
              </Pressable>
              <View style={st.input}>
                <SendInput
                  ref={input}
                  value={text}
                  onChangeText={setText}
                  placeholder="Your argument…"
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  accessibilityLabel="Your argument"
                  multiline
                  onSend={send}
                  editable={!busy}
                  style={st.inputText}
                />
                <Pressable accessibilityRole="button" accessibilityLabel="Send argument" onPress={send} disabled={!text.trim() || busy} hitSlop={8} style={{ opacity: !text.trim() || busy ? 0.4 : 1 }}>
                  <SendIcon />
                </Pressable>
              </View>
            </View>
          </>
        )}
      </View>

      {menu && (
        <Sheet onClose={() => setMenu(false)}>
          <Pressable accessibilityRole="button" onPress={() => (setMenu(false), setShowHint(true))} style={st.menuRow}>
            <Text style={st.menuLabel}>Get a hint</Text>
            <Text style={st.menuSub}>A fair pointer for your next argument</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={concede} style={st.menuRow}>
            <Text style={st.menuLabel}>Concede a point</Text>
            <Text style={st.menuSub}>Give ground where they’re right — then press on</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={end} style={st.menuRow}>
            <Text style={st.menuLabel}>End & summarise</Text>
            <Text style={st.menuSub}>See both positions, side by side</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => (setMenu(false), router.push({ pathname: '/chat/[id]', params: { id: p.id } }))} style={st.menuRow}>
            <Text style={st.menuLabel}>Chat with {p.short} instead</Text>
            <Text style={st.menuSub}>Leave the debate; it stays saved</Text>
          </Pressable>
        </Sheet>
      )}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  missing: { fontFamily: fonts.regular, fontSize: 14.5, color: colors.textSecondary, marginTop: 24 },
  header: { alignItems: 'center', paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#262626' },
  title: { fontFamily: fonts.medium, fontSize: 17, color: '#fff', marginTop: 4 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: '#9A9A9A' },
  versus: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, marginTop: 16 },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  sideName: { fontFamily: fonts.semibold, fontSize: 14, color: '#fff' },
  sideStance: { fontFamily: fonts.regular, fontSize: 12, color: '#9A9A9A', marginTop: 2 },
  vs: { fontFamily: fonts.serif, fontSize: 14.5, color: '#7C7C7C', paddingHorizontal: 8 },
  question: { marginHorizontal: 22, marginTop: 12, borderRadius: 12, backgroundColor: '#1C1C1C', paddingHorizontal: 14, paddingVertical: 12 },
  qLabel: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: '#9A9A9A' },
  qText: { fontFamily: fonts.serif, fontSize: 17.5, color: '#fff', marginTop: 4 },
  mine: { alignSelf: 'flex-end', maxWidth: '78%', backgroundColor: '#EDEDED', borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  mineText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: '#0E0E0E' },
  theirsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: '90%' },
  theirs: { flexShrink: 1, backgroundColor: '#1E1E1E', borderRadius: 16, borderTopLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  theirsText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: '#EDEDED' },
  turn: { fontFamily: fonts.italic, fontSize: 13, color: '#9A9A9A', textAlign: 'center', marginTop: 4 },
  hint: { backgroundColor: '#1C1C1C', borderRadius: 12, padding: 12 },
  hintTitle: { fontFamily: fonts.semibold, fontSize: 13, color: '#fff' },
  hintText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginTop: 3 },
  chips: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chip: { height: 34, paddingHorizontal: 15, borderRadius: 17, borderWidth: 1, borderColor: '#3A3A3A', backgroundColor: '#141414', justifyContent: 'center' },
  chipOn: { backgroundColor: '#EBEBEB', borderColor: '#EBEBEB' },
  chipText: { fontFamily: fonts.regular, fontSize: 14, color: '#fff' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  plus: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#1E1E1E', alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', borderRadius: 24, backgroundColor: '#1E1E1E', paddingLeft: 20, paddingRight: 16 },
  inputText: { flex: 1, maxHeight: 110, paddingTop: 13, paddingBottom: 13, color: '#fff', fontFamily: fonts.regular, fontSize: 14.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  menuRow: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#262626' },
  menuLabel: { fontFamily: fonts.medium, fontSize: 15.5, color: '#fff' },
  menuSub: { fontFamily: fonts.regular, fontSize: 12.5, color: '#8A8A8A', marginTop: 2 },
});
