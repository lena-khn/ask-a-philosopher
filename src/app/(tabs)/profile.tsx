// Profile — matches Figma "Launch v1 — Profile" (142:174428), the owner's original profile design.
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { bookTitle } from '@/components/discuss-sheet';
import { BookCover, TONE_ORDER } from '@/components/figma';
import { DotGrid, Portrait } from '@/components/ui';
import { BOOKS } from '@/data/books';
import { byId } from '@/data/philosophers';
import { useScreenInsets } from '@/lib/layout';
import { ALL_COUNT, TRIAL_DAYS, usePremium } from '@/lib/premium';
import { shownName, useProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import { Avatar } from '@/components/avatar';
import { NotebookList } from '@/components/notebook-list';
import { chatParams, listConversations, type ConversationSummary } from '@/lib/chat';
import { getBookmarks, getHighlights, timeAgo, type Bookmark, type Highlight } from '@/lib/highlights';
import { useAuth } from '@/state/auth';
import { getProgress, type Progress } from '@/state/storage';
import { colors, fonts } from '@/theme/tokens';

type Tab = 'notebook' | 'liked' | 'library' | 'chats' | 'saved';

function TabIcon({ kind, color }: { kind: Tab; color: string }) {
  const p = { stroke: color, strokeWidth: 1.3, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={20} height={16} viewBox="0 0 20 16">
      {kind === 'notebook' && <Path d="M5 1.5h10v13H5zM7.5 5h5M7.5 8h5M3.5 4h2M3.5 8h2M3.5 12h2" {...p} />}
      {kind === 'liked' && <Path d="M10 14s-6-3.6-6-8a3.2 3.2 0 016-1.5A3.2 3.2 0 0116 6c0 4.4-6 8-6 8z" {...p} />}
      {kind === 'library' && <Path d="M10 3.5C8.4 2.3 6 2 3 2.2v11c3-.2 5.4.1 7 1.3 1.6-1.2 4-1.5 7-1.3v-11c-3-.2-5.4.1-7 1.3zM10 3.5v11" {...p} />}
      {kind === 'chats' && <Path d="M10 2.5c3.9 0 7 2.4 7 5.4s-3.1 5.4-7 5.4c-.8 0-1.6-.1-2.3-.3L4 14.5l1-2.9C3.8 10.6 3 9.3 3 7.9c0-3 3.1-5.4 7-5.4z" {...p} />}
      {kind === 'saved' && <Path d="M6 1.8h8v12.4l-4-2.9-4 2.9z" {...p} />}
    </Svg>
  );
}

export default function Profile() {
  const insets = useScreenInsets();
  const plan = usePremium();
  const { session } = useAuth();
  const [menu, setMenu] = useState(false);
  const profile = useProfile();
  const name = shownName(profile.name);
  const [tab, setTab] = useState<Tab>('library');
  const [reading, setReading] = useState<Progress[]>([]);
  const [convos, setConvos] = useState<ConversationSummary[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);

  useFocusEffect(
    useCallback(() => {
      Promise.all(BOOKS.map((b) => getProgress(b.id))).then((l) => setReading(l.filter((p): p is Progress => !!p).sort((a, b) => b.updatedAt - a.updatedAt)));
      listConversations().then(setConvos);
      getHighlights().then(setHighlights);
      getBookmarks().then(setBookmarks);
    }, []),
  );

  const myBooks = reading.length ? reading.map((r) => BOOKS.find((b) => b.id === r.bookId)!).filter(Boolean) : BOOKS.slice(0, 3);

  return (
    <View style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 110 + insets.bottom }} showsVerticalScrollIndicator={false}>
        <View style={s.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings' as never)} hitSlop={9} style={s.gear}>
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" fill="#E6E6E6" />
            </Svg>
          </Pressable>
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel="Edit profile photo" onPress={() => router.push('/settings/edit-profile')} style={s.avatar}>
          <Avatar url={profile.avatarUrl} name={name || session?.user.email || '?'} size={129} />
        </Pressable>
        <Text style={s.name} numberOfLines={1}>{name || ' '}</Text>
        <Text style={s.email} numberOfLines={1}>{session?.user.email}</Text>
        {plan.premium ? (
          <View style={s.premiumBadge}>
            <Text style={s.premiumBadgeText}>Premium</Text>
          </View>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Try Premium: all ${ALL_COUNT} philosophers, no daily limits. ${TRIAL_DAYS} days free`} onPress={() => router.push('/premium' as never)} style={({ pressed }) => [s.premiumPill, pressed && { opacity: 0.85 }]}>
            <LinearGradient colors={colors.primaryGradient} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.premiumPillInner}>
              <Text style={s.premiumPillText}>Try Premium · {TRIAL_DAYS} days free</Text>
            </LinearGradient>
          </Pressable>
        )}
        {!!profile.bio && <Text style={s.bio}>{profile.bio}</Text>}
        {profile.favourites.length > 0 && (
          <View style={s.favRow}>
            {profile.favourites.slice(0, 6).map((id) => {
              const ph = byId(id);
              return ph ? (
                <Pressable key={id} accessibilityRole="button" accessibilityLabel={ph.name} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id } })}>
                  <Portrait source={ph.portrait} size={34} />
                </Pressable>
              ) : null;
            })}
          </View>
        )}

        <View style={s.tabs}>
          {(['notebook', 'liked', 'library', 'chats', 'saved'] as Tab[]).map((t) => (
            <Pressable key={t} accessibilityRole="tab" accessibilityLabel={t === 'library' ? 'My library' : t} accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={s.tabBtn}>
              <TabIcon kind={t} color={tab === t ? '#FFFFFF' : '#9C9C9C'} />
              <View style={[s.tabLine, tab === t && { backgroundColor: '#FFFFFF' }]} />
            </Pressable>
          ))}
        </View>

        {tab === 'library' ? (
          <>
            <Text style={s.section}>My library</Text>
            <Text style={s.sectionSub}>{reading.length ? 'Books you’re reading' : 'Start with one of these'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.books}>
              {myBooks.map((b) => {
                const author = byId(b.author)?.name ?? '';
                const p = reading.find((r) => r.bookId === b.id);
                const pct = p ? Math.round(((p.paragraph + 1) / p.total) * 100) : 0;
                return (
                  <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`${b.title}, ${pct}% read`} onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.id } })}>
                    <BookCover title={b.title} author={author} edition={b.translator ? `tr. ${b.translator}` : ''} tone={TONE_ORDER[BOOKS.indexOf(b) % TONE_ORDER.length]} bookId={b.id} />
                    {pct > 0 && (
                      <View style={s.progressRow}>
                        <View style={s.bar}><View style={[s.barFill, { width: `${pct}%` }]} /></View>
                        <Text style={s.pct}>{pct}%</Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : tab === 'notebook' ? (
          <NotebookList />
        ) : tab === 'liked' ? (
          <>
            <Text style={s.section}>Favourite philosophers</Text>
            <Text style={s.sectionSub}>Tap Add to choose several at once</Text>
            <View style={s.favGrid}>
              {profile.favourites.map((id) => {
                const ph = byId(id);
                return ph ? (
                  <Pressable key={id} accessibilityRole="button" accessibilityLabel={ph.name} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id } })} style={s.favItem}>
                    <Portrait source={ph.portrait} size={62} />
                    <Text style={s.favName} numberOfLines={1}>{ph.short}</Text>
                  </Pressable>
                ) : null;
              })}
              <Pressable accessibilityRole="button" accessibilityLabel="Add favourite philosophers" onPress={() => router.push({ pathname: '/philosophers', params: { pick: 'favourites' } })} style={s.favItem}>
                <View style={s.favAdd}><Text style={s.favPlus}>+</Text></View>
                <Text style={s.favName}>Add</Text>
              </Pressable>
            </View>
          </>
        ) : tab === 'chats' ? (
          <>
            <Text style={s.section}>Recent conversations</Text>
            <Text style={s.sectionSub}>{convos.length ? 'Private — only you can see them' : 'No conversations yet'}</Text>
            <View style={{ marginTop: 10 }}>
              {convos.slice(0, 6).map((c) => {
                const ph = byId(c.philosopherId);
                return ph ? (
                  <Pressable key={c.threadId} accessibilityRole="button" accessibilityLabel={`Conversation with ${ph.name}`} onPress={() => router.push({ pathname: '/chat/[id]', params: chatParams(c) })} style={s.listRow}>
                    <Portrait source={ph.portrait} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.listTitle}>{ph.short}{bookTitle(c.bookId) ? ` · ${bookTitle(c.bookId)}` : ''}</Text>
                      <Text style={s.listSub} numberOfLines={1}>{c.last.role === 'user' ? 'You: ' : ''}{c.last.text}</Text>
                    </View>
                    <Text style={s.listTime}>{timeAgo(c.last.createdAt)}</Text>
                  </Pressable>
                ) : null;
              })}
            </View>
            <Text accessibilityRole="button" onPress={() => router.push('/chat')} style={s.seeAll}>All chats →</Text>
          </>
        ) : (
          <>
            <Text style={s.section}>Saved from reading</Text>
            <Text style={s.sectionSub}>{highlights.length} highlight{highlights.length === 1 ? '' : 's'} · {bookmarks.length} bookmark{bookmarks.length === 1 ? '' : 's'}</Text>
            <View style={{ marginTop: 12, paddingLeft: 20, paddingRight: 22, gap: 10 }}>
              {highlights.slice(0, 5).map((h) => {
                const b = BOOKS.find((x) => x.id === h.bookId);
                return (
                  <Pressable key={h.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/reader/[id]', params: { id: h.bookId, at: String(h.paragraph), mark: '1' } })} style={[s.hl, { borderLeftColor: h.color }]}>
                    <Text style={s.hlQuote} numberOfLines={3}>“{h.quote}”</Text>
                    <Text style={s.listSub}>{b?.title} · {timeAgo(h.createdAt)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text accessibilityRole="button" onPress={() => router.push('/saved')} style={s.seeAll}>All highlights and bookmarks →</Text>
          </>
        )}
      </ScrollView>

      {menu && (
        <>
          <Pressable accessibilityLabel="Close menu" onPress={() => setMenu(false)} style={StyleSheet.absoluteFill} />
          <View style={[s.menu, { top: insets.top + 52 }]}>
            <Pressable accessibilityRole="button" onPress={() => supabase.auth.signOut()} style={s.menuItem}>
              <Text style={s.menuText}>Log out</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingRight: 20 },
  gear: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1E1E1E', borderWidth: 1, borderColor: '#2E2E2E', alignItems: 'center', justifyContent: 'center' },
  avatar: { alignSelf: 'center', marginTop: -14 },
  name: { fontFamily: fonts.medium, fontSize: 25.9, color: '#fff', textAlign: 'center', marginTop: 12, paddingHorizontal: 30 },
  bio: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18, color: '#DFDFDF', textAlign: 'center', marginTop: 10, paddingHorizontal: 60 },
  favRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 12 },
  email: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, textAlign: 'center', marginTop: 8 },
  tabs: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 16, marginTop: 30 },
  tabBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', gap: 8 },
  tabLine: { width: 26, height: 1.5, borderRadius: 1, backgroundColor: 'transparent' },
  section: { fontFamily: fonts.semibold, fontSize: 15.5, color: '#F4F4F4', marginLeft: 20, marginTop: 18 },
  sectionSub: { fontFamily: fonts.regular, fontSize: 12, color: 'rgba(255,255,255,0.63)', marginLeft: 20, marginTop: 9 },
  books: { paddingLeft: 20, paddingRight: 22, gap: 14, marginTop: 25 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#3C3C3C', overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: '#EDEDED' },
  pct: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  menu: { position: 'absolute', right: 26, backgroundColor: '#1A1A1A', borderRadius: 14, borderWidth: 1, borderColor: '#313131', paddingVertical: 4, minWidth: 150 },
  menuItem: { height: 44, justifyContent: 'center', paddingHorizontal: 16 },
  menuText: { fontFamily: fonts.medium, fontSize: 14.5, color: colors.dangerText },
  favGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingLeft: 20, paddingRight: 22, marginTop: 14 },
  favItem: { width: 66, alignItems: 'center' },
  favName: { fontFamily: fonts.medium, fontSize: 12.5, color: '#C8C8C8', marginTop: 6 },
  favAdd: { width: 62, height: 62, borderRadius: 31, borderWidth: 1, borderStyle: 'dashed', borderColor: '#5A5A5A', alignItems: 'center', justifyContent: 'center' },
  favPlus: { fontFamily: fonts.regular, fontSize: 22, color: '#C8C8C8' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 20, paddingRight: 22, paddingVertical: 9 },
  listTitle: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff' },
  listSub: { fontFamily: fonts.regular, fontSize: 12.5, color: '#A8A8A8', marginTop: 3 },
  listTime: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A' },
  hl: { borderLeftWidth: 2, paddingLeft: 12, paddingVertical: 4 },
  hlQuote: { fontFamily: fonts.serif, fontSize: 15.5, lineHeight: 22, color: '#EDEDED' },
  seeAll: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff', marginTop: 16, marginLeft: 20 },
  premiumPill: { alignSelf: 'center', marginTop: 12 },
  premiumPillInner: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 },
  premiumPillText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.background },
  premiumBadge: { alignSelf: 'center', marginTop: 8, backgroundColor: colors.gold, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  premiumBadgeText: { fontFamily: fonts.medium, fontSize: 11, color: '#1A1408' },
});
