// Chats inbox — matches Figma "Launch v1 — Chats" (142:170944). Group chats are hidden in v1.
// Lists every conversation on this phone (newest first), including questions asked from the reader.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Image } from 'expo-image';

import { Stack } from '@/components/dialogue';
import { bookTitle } from '@/components/discuss-sheet';
import { Chip, PAINTINGS, SearchIcon } from '@/components/figma';
import { DotGrid, Portrait, PortraitStack } from '@/components/ui';
import { PHILOSOPHERS, SCHOOL, byId } from '@/data/philosophers';
import { onCloudPulled } from '@/lib/cloud';
import { getChatMeta, listConversations, loadConversation, type ChatMeta, type ChatMsg, type ConversationSummary } from '@/lib/chat';
import { listGroups, loadGroupMessages, type Group, type GroupMsg } from '@/lib/groups';
import { useScreenInsets } from '@/lib/layout';
import { useSessions, type AnySession } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

// Ring colours from the Figma story row (Socrates red, Marcus teal, others neutral).
const RING: Record<string, string> = { socrates: '#C95D55', 'marcus-aurelius': '#4B999D' };
const FILTERS = ['All', 'Philosophers', 'Debates', 'Mentor'] as const;

/** A short piece of `text` around the first match of `q`, with the match in bold. */
function Snippet({ text, q, style }: { text: string; q: string; style: object }) {
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  if (i < 0) return <Text style={style} numberOfLines={1}>{text}</Text>;
  const from = Math.max(0, i - 24);
  return (
    <Text style={style} numberOfLines={1}>
      {from > 0 ? '…' : ''}
      {text.slice(from, i)}
      <Text style={{ color: '#fff', fontFamily: fonts.bold }}>{text.slice(i, i + q.length)}</Text>
      {text.slice(i + q.length)}
    </Text>
  );
}

function timeLabel(ts: number) {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const days = Math.floor((now.getTime() - ts) / 86_400_000);
  return days < 7 ? d.toLocaleDateString([], { weekday: 'short' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export default function Chats() {
  const insets = useScreenInsets();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [query, setQuery] = useState('');
  const [convos, setConvos] = useState<ConversationSummary[]>([]);
  const [groups, setGroups] = useState<{ group: Group; last?: GroupMsg }[]>([]);
  const [meta, setMeta] = useState<Record<string, ChatMeta>>({});
  // Every message of every conversation and group, so search finds anything you've said or read.
  const [allMsgs, setAllMsgs] = useState<Record<string, ChatMsg[]>>({});
  const [groupMsgs, setGroupMsgs] = useState<Record<string, GroupMsg[]>>({});
  useFocusEffect(
    useCallback(() => {
      const load = () => {
        listConversations().then(async (cs) => {
          setConvos(cs);
          const entries = await Promise.all(cs.map(async (c) => [c.threadId, await loadConversation(c.threadId)] as const));
          setAllMsgs(Object.fromEntries(entries));
        });
        getChatMeta().then(setMeta);
        listGroups().then(async (gs) => {
          const withMsgs = await Promise.all(gs.map(async (g) => ({ group: g, msgs: await loadGroupMessages(g.id) })));
          setGroups(withMsgs.map(({ group, msgs }) => ({ group, last: msgs.at(-1) })));
          setGroupMsgs(Object.fromEntries(withMsgs.map(({ group, msgs }) => [group.id, msgs])));
        });
      };
      load();
      // Chats arriving from the account (written on another device) show up without leaving the tab.
      return onCloudPulled(load);
    }, []),
  );
  const q = query.trim().toLowerCase();
  const has = (t: string | undefined) => !!t && t.toLowerCase().includes(q);
  // The latest message in a conversation that contains the search words (shown instead of the last message).
  const hitIn = (id: string) => (q ? [...(allMsgs[id] ?? [])].reverse().find((m) => has(m.text)) : undefined);
  // A book's own chat is named after the book (unless renamed); the general chat after the philosopher.
  const chatTitle = (c: ConversationSummary) => meta[c.threadId]?.title || bookTitle(c.bookId) || byId(c.philosopherId)?.short || '';
  const shown = convos.filter((c) => {
    const p = byId(c.philosopherId);
    if (q && !has(`${p?.name ?? ''} ${p?.short ?? ''} ${chatTitle(c)}`) && !hitIn(c.threadId)) return false;
    if (filter === 'Debates') return c.modes.includes('debate');
    if (filter === 'Mentor') return c.modes.includes('mentor');
    return true;
  });
  // Pinned chats first (Chat options → "Pin to top of Chats").
  shown.sort((a, b) => Number(!!meta[b.threadId]?.pinned) - Number(!!meta[a.threadId]?.pinned));
  const free = PHILOSOPHERS.filter((p) => p.free);
  const mentors = useSessions('mentor');
  const debates = useSessions('debate');
  const symposia = useSessions('symposium');
  const sessions: AnySession[] = [...mentors, ...debates, ...symposia]
    .filter((x) => (filter === 'Debates' ? x.kind !== 'mentor' : filter === 'Mentor' ? x.kind === 'mentor' : filter === 'All'))
    .filter((x) => {
      if (!q) return true;
      const text =
        x.kind === 'mentor'
          ? [x.belief, ...x.steps.flatMap((st) => [st.question, st.answer ?? ''])].join(' ')
          : x.kind === 'debate'
            ? [x.question, x.userSide, ...x.turns.map((t) => t.text)].join(' ')
            : [x.question, ...x.speeches.map((sp) => sp.text), ...x.audience.map((a) => a.text)].join(' ');
      const who = x.kind === 'symposium' ? x.members.map((m) => byId(m)?.name).join(' ') : byId(x.philosopherId)?.name;
      return has(`${text} ${who}`);
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  // Names and schools match from the start of a word ("hope" shouldn't find "Schopenhauer").
  const wordStart = new RegExp(`(^|[^\\p{L}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu');
  const people = q
    ? PHILOSOPHERS.filter((p) => wordStart.test(`${p.name} ${p.short} ${SCHOOL[p.id] ?? ''} ${p.tagline}`)).slice(0, 8)
    : [];
  const shownGroups = groups.filter(({ group }) => {
    if (!q) return true;
    return has(`${group.name} ${group.members.map((m) => byId(m)?.name).join(' ')}`) || (groupMsgs[group.id] ?? []).some((m) => has(m.text));
  });

  function openSession(x: AnySession) {
    if (x.kind === 'mentor') router.push({ pathname: x.reflection ? '/mentor/reflection/[id]' : '/mentor/[id]', params: { id: x.id } });
    else if (x.kind === 'debate') router.push({ pathname: x.summary ? '/debate/summary/[id]' : '/debate/[id]', params: { id: x.id } });
    else router.push({ pathname: x.status === 'ended' ? '/symposium/summary/[id]' : '/symposium/[id]', params: { id: x.id } });
  }

  return (
    <View style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: 110 + insets.bottom }} showsVerticalScrollIndicator={false}>
        <View style={s.titleRow}>
          <Text style={s.title}>Chats</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="New chat" hitSlop={5} onPress={() => router.push('/philosophers')} style={s.newChat}>
            {/* "New message": a pen writing on a page. */}
            <Svg width={19} height={19} viewBox="0 0 20 20">
              <Path d="M9 3.5H5.2A1.7 1.7 0 003.5 5.2v9.6a1.7 1.7 0 001.7 1.7h9.6a1.7 1.7 0 001.7-1.7V11" stroke="#0E0E0E" strokeWidth={1.6} fill="none" strokeLinecap="round" />
              <Path d="M14.6 2.9a1.6 1.6 0 012.3 2.3l-6.6 6.6-3 .7.7-3z" stroke="#0E0E0E" strokeWidth={1.6} fill="none" strokeLinejoin="round" />
            </Svg>
          </Pressable>
        </View>

        <View style={s.search}>
          <SearchIcon />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search chats, messages or philosophers"
            placeholderTextColor="rgba(255,255,255,0.30)"
            accessibilityLabel="Search chats, messages or philosophers"
            autoCorrect={false}
            returnKeyType="search"
            style={s.searchInput}
          />
          {!!query && (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={10}>
              <Text style={s.clear}>✕</Text>
            </Pressable>
          )}
        </View>

        {!q && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.stories}>
          <Pressable accessibilityRole="button" accessibilityLabel="New chat: choose a philosopher or make a group" onPress={() => router.push('/philosophers')} style={s.story}>
            <View style={[s.ring, { backgroundColor: '#1C1C1C', borderColor: '#4A4A4A' }]}>
              <Svg width={16} height={16} viewBox="0 0 16 16"><Path d="M8 3v10M3 8h10" stroke="#E6E6E6" strokeWidth={1.4} strokeLinecap="round" /></Svg>
            </View>
            <Text style={s.storyName}>New</Text>
          </Pressable>
          {free.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Chat with ${p.name}`} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id: p.id } })} style={s.story}>
              <View style={[s.ring, { borderColor: RING[p.id] ?? '#3C3C3C' }]}>
                <Portrait source={p.portrait} size={54} />
              </View>
              <Text style={s.storyName} numberOfLines={1}>{p.short}</Text>
            </Pressable>
          ))}
        </ScrollView>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {FILTERS.map((f) => (
            <Chip key={f} size="md" label={f} selected={filter === f} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>

        {!q && (
        <Pressable accessibilityRole="button" accessibilityLabel="The Symposium: watch great thinkers argue" onPress={() => router.push('/symposium' as never)} style={({ pressed }) => [s.sympo, pressed && { opacity: 0.85 }]}>
          <Image source={PAINTINGS.athens} style={s.sympoArt} contentFit="cover" />
          <View style={{ flex: 1 }}>
            <Text style={s.sympoTitle}>The Symposium</Text>
            <Text style={s.sympoSub}>Watch great thinkers argue the questions that matter</Text>
          </View>
          <Text style={s.sympoArrow}>→</Text>
        </Pressable>
        )}

        {people.length > 0 && (
          <>
            <Text style={s.section}>Philosophers</Text>
            {people.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Open ${p.name}`} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id: p.id } })} style={({ pressed }) => [s.row, pressed && { backgroundColor: '#161616' }]}>
                <Portrait source={p.portrait} size={44} />
                <View style={{ flex: 1 }}>
                  <Snippet text={p.name} q={q} style={s.rowName} />
                  <Text style={s.rowText} numberOfLines={1}>{SCHOOL[p.id]} · {allMsgs[p.id]?.length ? 'Continue or start a new chat' : 'Start a chat'}</Text>
                </View>
                <Text style={s.sympoArrow}>→</Text>
              </Pressable>
            ))}
            {(shown.length > 0 || shownGroups.length > 0 || sessions.length > 0) && <Text style={s.section}>Conversations</Text>}
          </>
        )}

        <View style={{ marginTop: 10 }}>
          {sessions.map((x) => {
            const ids = x.kind === 'symposium' ? x.members : [x.philosopherId];
            const p = byId(ids[0]);
            if (!p) return null;
            const tag = x.kind === 'mentor' ? 'MENTOR' : x.kind === 'debate' ? 'DEBATE' : 'SYMPOSIUM';
            const title = x.kind === 'symposium' ? x.members.map((m) => byId(m)?.short).join(' vs. ') : p.short;
            const preview =
              x.kind === 'mentor'
                ? `${x.reflection ? 'Reflection ready' : `Question ${Math.max(1, x.steps.length)}`} · “${x.belief}”`
                : x.kind === 'debate'
                  ? `${x.summary ? 'Summary ready' : 'Round ' + Math.max(1, Math.min(x.rounds, x.turns.filter((t) => t.role === 'assistant').length + 1))} · ${x.question}`
                  : `${x.status === 'ended' ? 'Summary' : x.status === 'paused' ? 'Paused' : 'Round ' + x.round + ' of 4'} · ${x.question}`;
            return (
              <Pressable key={`${x.kind}${x.id}`} accessibilityRole="button" accessibilityLabel={`${tag.toLowerCase()}: ${title}`} onPress={() => openSession(x)} style={({ pressed }) => [s.row, pressed && { backgroundColor: '#161616' }]}>
                {ids.length > 1 ? (
                  <View style={{ width: 50, alignItems: 'center' }}>
                    <Stack ids={ids} size={26} />
                  </View>
                ) : (
                  <Portrait source={p.portrait} size={50} />
                )}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={s.rowName} numberOfLines={1}>{title}</Text>
                    <View style={s.tag}><Text style={s.tagText}>{tag}</Text></View>
                  </View>
                  <Text style={s.rowText} numberOfLines={1}>{preview}</Text>
                </View>
                <Text style={s.rowTime}>{timeLabel(x.updatedAt)}</Text>
              </Pressable>
            );
          })}
          {(filter === 'All' || filter === 'Philosophers') &&
            shownGroups.map(({ group, last }) => {
              const hit = q ? [...(groupMsgs[group.id] ?? [])].reverse().find((m) => has(m.text)) : undefined;
              const shownMsg = hit ?? last;
              return (
                <Pressable
                  key={group.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Group with ${group.name}`}
                  onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } })}
                  style={({ pressed }) => [s.row, pressed && { backgroundColor: '#161616' }]}>
                  <View style={{ width: 50, alignItems: 'center' }}>
                    <PortraitStack sources={group.members.slice(0, 3).map((m) => byId(m)!.portrait)} size={26} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={s.rowName} numberOfLines={1}>{group.name}</Text>
                      <View style={s.tag}><Text style={s.tagText}>GROUP</Text></View>
                    </View>
                    <Snippet
                      text={shownMsg ? `${shownMsg.speaker ? `${byId(shownMsg.speaker)?.short}: ` : 'You: '}${shownMsg.text}` : 'New group — say hello'}
                      q={q}
                      style={s.rowText}
                    />
                  </View>
                  <Text style={s.rowTime}>{timeLabel(shownMsg?.createdAt ?? group.createdAt)}</Text>
                </Pressable>
              );
            })}
          {shown.map((c) => {
            const p = byId(c.philosopherId);
            if (!p) return null;
            const msg = hitIn(c.threadId) ?? c.last;
            const fromBook = c.bookId ? undefined : msg.context?.bookTitle;
            const preview = `${c.bookId ? `${p.short} · ` : ''}${msg.role === 'user' ? 'You: ' : ''}${msg.text}`;
            return (
              <Pressable
                key={c.threadId}
                accessibilityRole="button"
                accessibilityLabel={c.bookId ? `${chatTitle(c)}, conversation with ${p.name}` : `Conversation with ${p.name}`}
                onPress={() => router.push({ pathname: '/chat/[id]', params: c.bookId ? { id: p.id, book: c.bookId } : { id: p.id } })}
                style={({ pressed }) => [s.row, pressed && { backgroundColor: '#161616' }]}>
                <Portrait source={p.portrait} size={50} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {meta[c.threadId]?.pinned && (
                      <Svg width={11} height={11} viewBox="0 0 18 18"><Path d="M11 2.5l4.5 4.5-2.5 1-3 3 .5 3-1.5 1.5-7-7L3.5 7l3 .5 3-3zM2.5 15.5l4-4" stroke="#D6AA5A" strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
                    )}
                    <Text style={s.rowName} numberOfLines={1}>{chatTitle(c)}</Text>
                    {c.modes.includes('debate') && <View style={s.tag}><Text style={s.tagText}>DEBATE</Text></View>}
                    {c.modes.includes('mentor') && <View style={s.tag}><Text style={s.tagText}>MENTOR</Text></View>}
                    {c.modes.includes('ask') && <View style={s.tag}><Text style={s.tagText}>BOOK</Text></View>}
                  </View>
                  <Snippet text={`${fromBook ? `On ${fromBook}: ` : ''}${preview}`} q={q} style={s.rowText} />
                </View>
                <Text style={s.rowTime}>{timeLabel(msg.createdAt)}</Text>
              </Pressable>
            );
          })}
        </View>

        {shown.length === 0 && shownGroups.length === 0 && sessions.length === 0 && people.length === 0 && (
          <View style={s.empty}>
            <Text style={s.emptyTitle}>{q ? `Nothing found for “${query.trim()}”` : convos.length ? 'No conversations match' : 'No conversations yet'}</Text>
            <Text style={s.emptyText}>
              {q
                ? 'Search looks through every message, debate, Mentor session and symposium, and philosophers’ names and schools.'
                : convos.length
                ? 'Try another filter or search.'
                : 'Pick a philosopher above to start — or select a passage while reading and tap “Ask”. Your conversations will appear here.'}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 22, paddingRight: 22 },
  title: { fontFamily: fonts.bold, fontSize: 26, color: '#fff' },
  newChat: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#EDEDED', alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 42, borderRadius: 62, backgroundColor: '#1C1C1C', marginHorizontal: 22, marginTop: 14, paddingHorizontal: 18 },
  searchInput: { flex: 1, height: 40, color: '#fff', fontFamily: fonts.medium, fontSize: 13.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  stories: { paddingHorizontal: 22, gap: 14, marginTop: 16 },
  story: { width: 62, alignItems: 'center' },
  ring: { width: 62, height: 62, borderRadius: 31, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  storyName: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.textSecondary, marginTop: 6 },
  chips: { paddingHorizontal: 22, gap: 8, marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingVertical: 11 },
  rowName: { fontFamily: fonts.bold, fontSize: 15, color: '#fff', flexShrink: 1 },
  rowText: { fontFamily: fonts.medium, fontSize: 13.5, color: '#C8C8C8', marginTop: 3 },
  rowTime: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#9C9C9C', alignSelf: 'flex-start', marginTop: 4 },
  tag: { backgroundColor: '#2C2C2C', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  tagText: { fontFamily: fonts.semibold, fontSize: 12, color: '#D2D2D2', letterSpacing: 0.4 },
  sympo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 22, marginTop: 14, padding: 10, borderRadius: 16, backgroundColor: '#161616', borderWidth: 1, borderColor: '#262626' },
  sympoArt: { width: 54, height: 54, borderRadius: 12 },
  sympoTitle: { fontFamily: fonts.serif, fontSize: 18.5, color: '#fff' },
  sympoSub: { fontFamily: fonts.regular, fontSize: 12.5, color: '#A8A8A8', marginTop: 2 },
  sympoArrow: { fontFamily: fonts.medium, fontSize: 18, color: '#C5C5C5', paddingHorizontal: 6 },
  clear: { color: '#9C9C9C', fontSize: 15, paddingHorizontal: 4 },
  section: { fontFamily: fonts.semibold, fontSize: 13, color: '#9C9C9C', letterSpacing: 0.6, marginTop: 18, marginBottom: 4, paddingHorizontal: 22 },
  empty: { marginHorizontal: 22, marginTop: 28, padding: 20, borderRadius: 16, backgroundColor: '#161616', borderWidth: 1, borderColor: '#262626' },
  emptyTitle: { fontFamily: fonts.semibold, fontSize: 15, color: '#fff' },
  emptyText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 20, color: '#B5B5B5', marginTop: 6 },
});
