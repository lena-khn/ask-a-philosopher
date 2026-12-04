// Group chat with 2–5 philosophers.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Sheet } from '@/components/dialogue';
import { BackCircle, GradientButton } from '@/components/figma';
import { SendInput } from '@/components/send-input';
import { Toggle } from '@/components/toggle';
import { DotGrid, Portrait, PortraitStack } from '@/components/ui';
import { byId } from '@/data/philosophers';

import { BusyError, LimitReachedError, makeMsg } from '@/lib/chat';
import { GROUP_DAILY_REPLIES, LIMITS_ON, deleteGroup, getGroup, groupReply, loadGroupMessages, repliesUsedToday, saveGroupMessages, secondWord, updateGroup, type Group, type GroupMsg } from '@/lib/groups';
import { colors, fonts } from '@/theme/tokens';

export default function GroupChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  // undefined = still loading, null = no such group.
  const [group, setGroup] = useState<Group | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<GroupMsg[]>([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Philosophers who still owe a reply after something failed ("Try again"). */
  const [waiting, setWaiting] = useState<string[]>([]);
  const [used, setUsed] = useState(0);
  const [sheet, setSheet] = useState<null | 'options' | 'rename' | 'delete'>(null);
  const [nameText, setNameText] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    Promise.all([getGroup(id), loadGroupMessages(id)]).then(([g, all]) => {
      setGroup(g ?? null);
      setMsgs(all);
      // The app was closed before anyone answered: offer to ask again.
      if (g?.settings.autoReply && all.length && !all.at(-1)!.speaker) {
        setWaiting(g.members.filter((m) => byId(m)));
        setNotice('Nobody has answered your last message yet.');
      }
    });
    repliesUsedToday().then(setUsed);
    return () => {
      alive.current = false;
    };
  }, [id]);

  if (group === undefined) return <View style={s.screen} />;
  if (group === null) {
    return (
      <View style={[s.screen, { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }]}>
        <Text style={s.introTitle}>This group isn’t here any more</Text>
        <Text style={s.introText}>It may have been deleted, or made on another phone.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.replace('/philosophers')} style={s.retry}>
          <Text style={s.retryText}>Make a new group</Text>
        </Pressable>
      </View>
    );
  }
  const members = group.members.filter((m) => byId(m));
  const names = Object.fromEntries(members.map((m) => [m, byId(m)!.short]));
  const left = LIMITS_ON ? Math.max(0, GROUP_DAILY_REPLIES - used) : Infinity;

  /** Ask each philosopher in turn; whoever can't answer is kept for "Try again". */
  async function run(g: Group, speakers: string[], from: GroupMsg[]) {
    let all = from;
    setNotice(null);
    setWaiting([]);
    for (let i = 0; i < speakers.length; i++) {
      if (!alive.current) return;
      setTyping(speakers[i]);
      try {
        const reply = await groupReply(g, speakers[i], all, names);
        all = [...all, reply];
        setMsgs(all);
        await saveGroupMessages(g.id, all);
        setUsed((u) => u + 1);
      } catch (e) {
        if (e instanceof LimitReachedError) setNotice(`That’s today’s ${GROUP_DAILY_REPLIES} group replies. Your group is saved — they’ll be back tomorrow.`);
        else {
          setWaiting(speakers.slice(i));
          setNotice(
            e instanceof BusyError
              ? `${names[speakers[i]]} couldn’t answer just now — lots of people are talking to the philosophers. Wait a minute, then try again.`
              : 'No answer came back. Check your internet connection and try again. Your message is saved.',
          );
        }
        break;
      }
    }
    setTyping(null);
  }

  async function change(patch: Partial<Group['settings']>) {
    if (!group) return;
    const settings = { ...group.settings, ...patch };
    setGroup({ ...group, settings });
    await updateGroup(group.id, { settings });
  }

  async function send() {
    const q = text.trim();
    if (!q || typing || !group) return;
    setText('');
    const all: GroupMsg[] = [...msgs, makeMsg('user', q, { mode: 'group' })];
    setMsgs(all);
    saveGroupMessages(group.id, all);

    // Who answers: the philosophers you @mention; otherwise everyone (auto-reply).
    const low = q.toLowerCase();
    const mentioned = members.filter((m) => low.includes(`@${names[m].toLowerCase()}`));
    if (!group.settings.autoReply && mentioned.length === 0) {
      setNotice(`Mention someone to get a reply, e.g. @${names[members[0]]}.`);
      return;
    }
    let speakers = mentioned.length ? mentioned : members;
    // A short second round where one philosopher (never the one who just spoke) comes back at the others.
    if (group.settings.respondToEachOther && speakers.length > 1) speakers = [...speakers, secondWord(speakers)];
    await run(group, speakers, all);
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior="padding">
      <DotGrid />
      <View style={[s.header, { paddingTop: insets.top + 10 }]}>
        <BackCircle onPress={() => (router.canGoBack() ? router.back() : router.replace('/chat'))} />
        <PortraitStack sources={members.map((m) => byId(m)!.portrait)} size={30} />
        <View style={{ flex: 1 }}>
          <Text style={s.title} numberOfLines={1}>{group.name}</Text>
          <Text style={s.sub} numberOfLines={1}>{LIMITS_ON ? `Group · ${left} of ${GROUP_DAILY_REPLIES} replies left today` : `Group · ${members.length} philosophers`}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Group options" hitSlop={7} onPress={() => setSheet('options')} style={s.options}>
          <Svg width={14} height={4} viewBox="0 0 14 4"><Circle cx={2} cy={2} r={1.4} fill="#fff" /><Circle cx={7} cy={2} r={1.4} fill="#fff" /><Circle cx={12} cy={2} r={1.4} fill="#fff" /></Svg>
        </Pressable>
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 18, gap: 12 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {msgs.length === 0 && (
          <View style={s.intro}>
            <PortraitStack sources={members.map((m) => byId(m)!.portrait)} size={52} />
            <Text style={s.introTitle}>A table for {members.length}</Text>
            <Text style={s.introText}>
              Ask anything and {group.settings.autoReply ? 'each philosopher will answer in turn' : 'mention someone with @ to bring them in'}.{LIMITS_ON ? ` ${GROUP_DAILY_REPLIES} philosopher replies a day.` : ''}
            </Text>
          </View>
        )}
        {msgs.map((m) =>
          m.speaker ? (
            <View key={m.id} style={s.theirsRow}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${names[m.speaker] ?? 'philosopher'}`} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id: m.speaker! } })}>
                {byId(m.speaker) && <Portrait source={byId(m.speaker)!.portrait} size={28} />}
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={s.speaker}>{names[m.speaker]}</Text>
                <View style={s.theirs}><Text style={s.theirsText}>{m.text}</Text></View>
                {(m.sources ?? []).slice(0, 1).map((src, i) => (
                  <Text
                    key={i}
                    accessibilityRole={src.bookId ? 'link' : undefined}
                    onPress={src.bookId ? () => router.push({ pathname: '/reader/[id]', params: { id: src.bookId!, ...(src.paragraph != null ? { at: String(src.paragraph), mark: '1' } : {}) } }) : undefined}
                    style={s.source}>
                    {src.label}
                    {src.bookId ? ' · Open' : ''}
                  </Text>
                ))}
              </View>
            </View>
          ) : (
            <View key={m.id} style={{ alignItems: 'flex-end' }}>
              <View style={s.mine}><Text style={s.mineText}>{m.text}</Text></View>
            </View>
          ),
        )}
        {typing && (
          <View style={s.theirsRow}>
            <Portrait source={byId(typing)!.portrait} size={28} />
            <View style={[s.theirs, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
              <ActivityIndicator size="small" color="#9C9C9C" />
              <Text style={[s.theirsText, { color: '#9C9C9C' }]}>{names[typing]} is thinking…</Text>
            </View>
          </View>
        )}
        {notice && (
          <View style={s.notice}>
            <Text style={s.noticeText}>{notice}</Text>
            {waiting.length > 0 && !typing && (
              <Pressable accessibilityRole="button" onPress={() => run(group, waiting, msgs)} style={s.retry}>
                <Text style={s.retryText}>Try again</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>

      <View style={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 16 }}>
        <Text style={s.disclaimer}>Each philosopher is an AI interpretation and can be wrong.</Text>
        {/* Tap a name to ask that philosopher only. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginBottom: 8 }} contentContainerStyle={{ gap: 8 }}>
          {members.map((m) => (
            <Pressable key={m} accessibilityRole="button" accessibilityLabel={`Mention ${names[m]}`} onPress={() => setText((t) => (t.includes(`@${names[m]}`) ? t : `@${names[m]} ${t}`))} style={s.mention}>
              <Text style={s.mentionText}>@{names[m]}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={s.input}>
          <SendInput
            value={text}
            onChangeText={setText}
            placeholder={left === 0 ? 'Back tomorrow…' : group.settings.autoReply ? 'Ask the table…' : `Ask… (use @${names[members[0]]})`}
            placeholderTextColor="rgba(255,255,255,0.3)"
            accessibilityLabel="Message the group"
            multiline
            onSend={send}
            style={s.inputText}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={send} disabled={!text.trim() || !!typing} style={[s.send, (!text.trim() || !!typing) && { opacity: 0.4 }]}>
            <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M7 12V2.5M3 6.3L7 2.3l4 4" stroke="#0E0E0E" strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
        </View>
      </View>

      {sheet === 'options' && (
        <Sheet onClose={() => setSheet(null)}>
          <Text style={s.sheetTitle}>{group.name}</Text>
          <View style={s.setRow}>
            <Text style={s.setText}>Reply automatically</Text>
            <Toggle label="Reply automatically" value={group.settings.autoReply} onChange={(v) => change({ autoReply: v })} />
          </View>
          <View style={s.setRow}>
            <Text style={s.setText}>Let them respond to each other</Text>
            <Toggle label="Let them respond to each other" value={group.settings.respondToEachOther} onChange={(v) => change({ respondToEachOther: v })} />
          </View>
          <View style={s.setRow}>
            <Text style={s.setText}>Keep it brief</Text>
            <Toggle label="Keep it brief" value={group.settings.brief} onChange={(v) => change({ brief: v })} />
          </View>
          <Pressable accessibilityRole="button" onPress={() => (setNameText(group.name), setSheet('rename'))} style={s.setRow}>
            <Text style={s.setText}>Rename group</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setSheet('delete')} style={s.setRow}>
            <Text style={[s.setText, { color: colors.dangerText }]}>Delete group</Text>
          </Pressable>
        </Sheet>
      )}
      {sheet === 'rename' && (
        <Sheet onClose={() => setSheet(null)}>
          <Text style={s.sheetTitle}>Rename group</Text>
          <TextInput value={nameText} onChangeText={setNameText} autoFocus maxLength={40} accessibilityLabel="Group name" style={s.nameInput} />
          <GradientButton
            label="Save"
            disabled={!nameText.trim()}
            onPress={async () => {
              setGroup((await updateGroup(group.id, { name: nameText.trim() })) ?? group);
              setSheet(null);
            }}
            style={{ marginTop: 16 }}
          />
        </Sheet>
      )}
      {sheet === 'delete' && (
        <Sheet onClose={() => setSheet(null)}>
          <Text style={s.sheetTitle}>Delete this group?</Text>
          <Text style={s.noticeText}>The whole conversation is removed from this phone. This can’t be undone.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              await deleteGroup(group.id);
              if (router.canGoBack()) router.back();
              else router.replace('/chat');
            }}
            style={s.dangerBtn}>
            <Text style={s.dangerText}>Delete group</Text>
          </Pressable>
        </Sheet>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#282828', backgroundColor: colors.background },
  title: { fontFamily: fonts.semibold, fontSize: 16, color: '#fff' },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: '#8C8C8C', marginTop: 2 },
  intro: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 12, gap: 8 },
  introTitle: { fontFamily: fonts.serif, fontSize: 22, color: '#fff', marginTop: 6 },
  introText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary, textAlign: 'center' },
  theirsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: '90%' },
  speaker: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.gold, marginBottom: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#1C1C1C', borderRadius: 18, borderTopLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  theirsText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, color: '#EDEDED' },
  source: { fontFamily: fonts.medium, fontSize: 12, color: '#8C8C8C', marginTop: 4 },
  mine: { maxWidth: '78%', backgroundColor: '#EDEDED', borderRadius: 18, borderBottomRightRadius: 4, paddingHorizontal: 15, paddingVertical: 10 },
  mineText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, color: '#0E0E0E' },
  notice: { borderWidth: 1, borderColor: 'rgba(214,170,90,0.45)', borderRadius: 12, padding: 12, backgroundColor: 'rgba(214,170,90,0.06)' },
  noticeText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary },
  retry: { alignSelf: 'flex-start', minHeight: 36, paddingHorizontal: 18, borderRadius: 18, backgroundColor: '#EDEDED', justifyContent: 'center', marginTop: 10 },
  retryText: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#0E0E0E' },
  options: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#1E1E1E', alignItems: 'center', justifyContent: 'center' },
  mention: { height: 30, borderRadius: 15, borderWidth: 1, borderColor: '#313131', backgroundColor: '#131313', paddingHorizontal: 12, justifyContent: 'center' },
  mentionText: { fontFamily: fonts.medium, fontSize: 12.5, color: '#DCDCDC' },
  sheetTitle: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff', marginBottom: 8 },
  setRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  setText: { flex: 1, fontFamily: fonts.regular, fontSize: 15.5, color: '#EDEDED' },
  nameInput: { height: 46, borderRadius: 12, backgroundColor: '#262626', paddingHorizontal: 16, marginTop: 6, color: '#fff', fontFamily: fonts.regular, fontSize: 15.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  dangerBtn: { height: 50, borderRadius: 25, backgroundColor: '#C95D55', alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  dangerText: { fontFamily: fonts.semibold, fontSize: 15.5, color: '#fff' },
  disclaimer: { fontFamily: fonts.regular, fontSize: 12, color: '#6E6E6E', textAlign: 'center', marginBottom: 8 },
  input: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 24, backgroundColor: '#1C1C1C', paddingLeft: 18, paddingRight: 6 },
  inputText: { flex: 1, maxHeight: 110, paddingTop: 13, paddingBottom: 13, color: '#fff', fontFamily: fonts.medium, fontSize: 14, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EDEDED', alignItems: 'center', justifyContent: 'center' },
});
