// Search — matches Figma "Search — Start" and "Search — Results" (Search & system states).
// Start: recent searches, an Explore mosaic of themes and quotes, "Search within".
// Results: All / Philosophers / Passages / Books / From you, with a concept card on top.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { BackCircle, BookCover, SearchIcon, TONE_ORDER } from '@/components/figma';
import { DotGrid, Portrait } from '@/components/ui';
import { BOOKS, loadBook } from '@/data/books';
import { IDEAS } from '@/data/feed';
import { PHILOSOPHERS, SCHOOL, byId } from '@/data/philosophers';
import { listConversations, type ConversationSummary } from '@/lib/chat';
import { getHighlights, type Highlight } from '@/lib/highlights';
import { colors, fonts } from '@/theme/tokens';

const RECENT_KEY = 'recentSearches';
const FILTERS = ['All', 'Philosophers', 'Passages', 'Books', 'From you'] as const;
type Filter = (typeof FILTERS)[number];

// Explore mosaic: themes with paintings, and quotes taken word for word from the books.
const THEMES = [
  { label: 'Knowledge', q: 'knowledge', art: require('@/assets/art/rembrandt-aristotle.jpg'), tall: true },
  { label: 'Death & courage', q: 'death', art: require('@/assets/art/death-of-socrates.jpg'), tall: true },
  { label: 'Justice', q: 'justice', art: require('@/assets/art/pericles.jpg'), tall: false },
  { label: 'Beauty', q: 'beauty', art: require('@/assets/art/parnassus.jpg'), tall: false },
];
const QUOTES = [
  { bookId: 'meditations', find: 'I am rising to the work of a human being', authorId: 'marcus-aurelius', cite: 'Marcus Aurelius · V.1' },
  { bookId: 'apology', find: 'the unexamined life is not worth living', authorId: 'socrates', cite: 'Socrates · Apology' },
];
function verifiedQuote(q: (typeof QUOTES)[number]) {
  const b = loadBook(q.bookId);
  const i = b?.paragraphs.findIndex((p) => 'p' in p && p.p.includes(q.find)) ?? -1;
  return i >= 0 ? { ...q, paragraph: i } : null; // only shown if the words are really in the book
}

type Passage = { bookId: string; title: string; authorId: string; paragraph: number; text: string };

function searchPassages(words: string[], limit = 12): { list: Passage[]; total: number } {
  const list: Passage[] = [];
  let total = 0;
  for (const meta of BOOKS) {
    const book = loadBook(meta.id); // bundled books and any book opened this session
    if (!book) continue;
    book.paragraphs.forEach((p, i) => {
      if (!('p' in p)) return;
      const t = p.p.toLowerCase();
      if (words.every((w) => t.includes(w))) {
        total++;
        if (list.length < limit) list.push({ bookId: meta.id, title: meta.title, authorId: meta.author, paragraph: i, text: p.p });
      }
    });
  }
  return { list, total };
}

function snippet(text: string, words: string[]) {
  const i = text.toLowerCase().indexOf(words[0] ?? '');
  const start = Math.max(0, i - 60);
  return (start > 0 ? '…' : '') + text.slice(start, start + 170) + (text.length > start + 170 ? '…' : '');
}

export default function Search() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const [filter, setFilter] = useState<Filter>('All');
  const [recent, setRecent] = useState<string[]>([]);
  const [mine, setMine] = useState<{ hl: Highlight[]; chats: ConversationSummary[] }>({ hl: [], chats: [] });

  useEffect(() => {
    AsyncStorage.getItem(RECENT_KEY).then((r) => r && setRecent(JSON.parse(r))).catch(() => {});
    Promise.all([getHighlights(), listConversations()]).then(([hl, chats]) => setMine({ hl, chats }));
  }, []);

  const remember = (term: string) => {
    const t = term.trim();
    if (!t) return;
    const next = [t, ...recent.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 6);
    setRecent(next);
    AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
  };
  const run = (term: string) => {
    setQ(term);
    remember(term);
  };

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/s$/, ''));
  const has = (text: string) => words.length > 0 && words.every((w) => text.toLowerCase().includes(w));

  const concept = useMemo(() => IDEAS.find((i) => has(`${i.title} ${i.school}`)) ?? IDEAS.find((i) => has(`${i.title} ${i.school} ${i.body}`)), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const people = useMemo(() => PHILOSOPHERS.filter((p) => has(`${p.name} ${SCHOOL[p.id]} ${(p.tags ?? []).join(' ')} ${p.tagline}`)), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const books = useMemo(
    () => BOOKS.filter((b) => has(`${b.title} ${b.writtenBy ?? ''} ${b.translator ?? ''} ${b.featuring.map((f) => `${byId(f)?.name} ${(byId(f)?.tags ?? []).join(' ')}`).join(' ')}`)).slice(0, 12),
    [q], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const passages = useMemo(() => (words.length ? searchPassages(words) : { list: [], total: 0 }), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const fromYou = useMemo(
    () => ({
      hl: mine.hl.filter((h) => has(h.quote)).slice(0, 4),
      chats: mine.chats.filter((c) => has(`${byId(c.philosopherId)?.name} ${c.last.text}`)).slice(0, 4),
    }),
    [q, mine], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const show = (f: Filter) => filter === 'All' || filter === f;
  const nothing = words.length > 0 && !concept && !people.length && !books.length && !passages.list.length && !fromYou.hl.length && !fromYou.chats.length;
  const quotes = useMemo(() => QUOTES.map(verifiedQuote).filter(Boolean) as (ReturnType<typeof verifiedQuote> & object)[], []);

  return (
    <View style={s.screen}>
      <DotGrid />
      <View style={[s.top, { paddingTop: insets.top + 10 }]}>
        <BackCircle />
        <View style={s.search}>
          <SearchIcon />
          <TextInput
            autoFocus={!params.q}
            value={q}
            onChangeText={setQ}
            onSubmitEditing={() => remember(q)}
            placeholder="Search ideas, thinkers, books…"
            placeholderTextColor="rgba(255,255,255,0.3)"
            accessibilityLabel="Search ideas, thinkers and books"
            autoCorrect={false}
            returnKeyType="search"
            style={s.input}
          />
          {!!q && (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQ('')} hitSlop={10}>
              <Text style={{ color: '#9C9C9C' }}>✕</Text>
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!words.length ? (
          <>
            {recent.length > 0 && (
              <>
                <View style={s.rowBetween}>
                  <Text style={s.h}>Recent</Text>
                  <Text
                    style={s.clear}
                    onPress={() => {
                      setRecent([]);
                      AsyncStorage.removeItem(RECENT_KEY).catch(() => {});
                    }}>
                    Clear
                  </Text>
                </View>
                {recent.map((r) => (
                  <Pressable key={r} accessibilityRole="button" onPress={() => run(r)} style={s.recent}>
                    <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M6 1.5a4.5 4.5 0 104.5 4.5M6 3.5V6l1.6 1" stroke="#9C9C9C" strokeWidth={1} fill="none" strokeLinecap="round" /></Svg>
                    <Text style={s.recentText}>{r}</Text>
                    <Text style={s.arrow}>↗</Text>
                  </Pressable>
                ))}
              </>
            )}

            <Text style={[s.h, { marginLeft: 22, marginTop: 22, marginBottom: 10 }]}>Explore</Text>
            <View style={s.mosaic}>
              <View style={s.col}>
                <ThemeTile t={THEMES[0]} onPress={() => run(THEMES[0].q)} />
                {quotes[1] && <QuoteTile q={quotes[1]} />}
                <ThemeTile t={THEMES[2]} onPress={() => run(THEMES[2].q)} />
              </View>
              <View style={s.col}>
                {quotes[0] && <QuoteTile q={quotes[0]} />}
                <ThemeTile t={THEMES[1]} onPress={() => run(THEMES[1].q)} />
                <ThemeTile t={THEMES[3]} onPress={() => run(THEMES[3].q)} />
              </View>
            </View>

            <Text style={[s.h, { marginLeft: 22, marginTop: 22, marginBottom: 10 }]}>Search within</Text>
            <View style={s.chips}>
              {(['Philosophers', 'Books', 'Passages', 'From you'] as Filter[]).map((f) => (
                <Pressable key={f} accessibilityRole="button" onPress={() => setFilter(f)} style={[s.chip, filter === f && s.chipOn]}>
                  <Text style={[s.chipText, filter === f && { color: '#0E0E0E' }]}>{f === 'From you' ? 'My notes & chats' : f}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chips, { flexWrap: 'nowrap', marginTop: 4 }]}>
              {FILTERS.map((f) => (
                <Pressable key={f} accessibilityRole="tab" accessibilityState={{ selected: filter === f }} onPress={() => setFilter(f)} style={[s.chip, filter === f && s.chipOn]}>
                  <Text style={[s.chipText, filter === f && { color: '#0E0E0E' }]}>{f}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {filter === 'All' && concept && (
              <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: concept.authorId } })} style={s.concept}>
                <Text style={s.conceptLabel}>CONCEPT · {concept.school.toUpperCase()}</Text>
                <Text style={s.conceptTitle}>{concept.title}</Text>
                <Text style={s.conceptBody}>{concept.body}</Text>
                <Text style={s.related}>Ask {byId(concept.authorId)?.short} about it →</Text>
              </Pressable>
            )}

            {show('Philosophers') && people.length > 0 && (
              <>
                <Header title="Philosophers" count={people.length} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 22, gap: 18 }}>
                  {people.map((p) => (
                    <Pressable key={p.id} accessibilityRole="button" onPress={() => { remember(q); router.push({ pathname: '/philosopher/[id]', params: { id: p.id } }); }} style={{ alignItems: 'center', width: 70 }}>
                      <Portrait source={p.portrait} size={58} />
                      <Text style={s.pName} numberOfLines={1}>{p.short}</Text>
                      <Text style={s.pSub} numberOfLines={1}>{SCHOOL[p.id]}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}

            {show('Passages') && passages.list.length > 0 && (
              <>
                <Header title="Passages" count={passages.total} />
                {passages.list.slice(0, filter === 'All' ? 4 : 12).map((p) => (
                  <Pressable key={`${p.bookId}-${p.paragraph}`} accessibilityRole="button" onPress={() => { remember(q); router.push({ pathname: '/reader/[id]', params: { id: p.bookId, at: String(p.paragraph), mark: '1' } }); }} style={s.row}>
                    <BookCover width={30} title={p.title} author={byId(p.authorId)?.name ?? ''} edition="" tone={TONE_ORDER[BOOKS.findIndex((b) => b.id === p.bookId) % TONE_ORDER.length]} bookId={p.bookId} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle} numberOfLines={1}>{p.title}</Text>
                      <Text style={s.passage} numberOfLines={3}>{snippet(p.text, words)}</Text>
                    </View>
                  </Pressable>
                ))}
              </>
            )}

            {show('Books') && books.length > 0 && (
              <>
                <Header title="Books" count={books.length} />
                {books.slice(0, filter === 'All' ? 4 : 12).map((b) => (
                  <Pressable key={b.id} accessibilityRole="button" onPress={() => { remember(q); router.push({ pathname: '/book/[id]', params: { id: b.id } }); }} style={s.row}>
                    <BookCover width={30} title={b.title} author={byId(b.author)?.name ?? ''} edition="" tone={TONE_ORDER[BOOKS.indexOf(b) % TONE_ORDER.length]} bookId={b.id} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle} numberOfLines={1}>{b.title}</Text>
                      <Text style={s.pSub}>{b.writtenBy ?? byId(b.author)?.name}{b.translator ? ` · tr. ${b.translator}` : ''}</Text>
                    </View>
                  </Pressable>
                ))}
              </>
            )}

            {show('From you') && (fromYou.hl.length > 0 || fromYou.chats.length > 0) && (
              <>
                <Header title="From you" count={fromYou.hl.length + fromYou.chats.length} right="Private" />
                {fromYou.hl.map((h) => (
                  <Pressable key={h.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/reader/[id]', params: { id: h.bookId, at: String(h.paragraph), mark: '1' } })} style={s.row}>
                    <View style={[s.mineIcon, { borderColor: h.color }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle}>Highlight · {BOOKS.find((b) => b.id === h.bookId)?.title}</Text>
                      <Text style={s.passage} numberOfLines={2}>“{h.quote}”</Text>
                    </View>
                  </Pressable>
                ))}
                {fromYou.chats.map((c) => (
                  <Pressable key={c.philosopherId} accessibilityRole="button" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.philosopherId } })} style={s.row}>
                    <Portrait source={byId(c.philosopherId)!.portrait} size={30} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle}>Chat with {byId(c.philosopherId)?.short}</Text>
                      <Text style={s.passage} numberOfLines={1}>{c.last.text}</Text>
                    </View>
                  </Pressable>
                ))}
              </>
            )}

            {nothing && <Text style={s.empty}>Nothing found for “{q.trim()}”. Try a philosopher, a book or a topic like “freedom” or “stoicism”.</Text>}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Header({ title, count, right }: { title: string; count: number; right?: string }) {
  return (
    <View style={s.rowBetween}>
      <Text style={s.h}>{title}</Text>
      <Text style={s.clear}>{right ?? count}</Text>
    </View>
  );
}

function ThemeTile({ t, onPress }: { t: (typeof THEMES)[number]; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Explore ${t.label}`} onPress={onPress} style={[s.tile, { height: t.tall ? 200 : 132 }]}>
      <Image source={t.art} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={s.tileShade} />
      <Text style={s.tileLabel}>{t.label}</Text>
    </Pressable>
  );
}

function QuoteTile({ q }: { q: { bookId: string; find: string; authorId: string; cite: string; paragraph: number } }) {
  const p = byId(q.authorId);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/reader/[id]', params: { id: q.bookId, at: String(q.paragraph), mark: '1' } })} style={s.quoteTile}>
      <Text style={s.quote}>“{q.find.charAt(0).toUpperCase() + q.find.slice(1)}.”</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
        {p && <Portrait source={p.portrait} size={18} />}
        <Text style={s.quoteCite}>{q.cite}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingBottom: 12 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, borderRadius: 22, backgroundColor: '#1C1C1C', paddingHorizontal: 16 },
  input: { flex: 1, height: 42, color: '#fff', fontFamily: fonts.medium, fontSize: 14, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 22, marginTop: 20, marginBottom: 8 },
  h: { fontFamily: fonts.semibold, fontSize: 15.5, color: '#fff' },
  clear: { fontFamily: fonts.regular, fontSize: 12.5, color: '#9C9C9C' },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 22, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#232323' },
  recentText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: '#E5E5E5' },
  arrow: { fontSize: 13.5, color: '#9C9C9C' },
  mosaic: { flexDirection: 'row', gap: 10, paddingHorizontal: 22 },
  col: { flex: 1, gap: 10 },
  tile: { borderRadius: 14, overflow: 'hidden', justifyContent: 'flex-end' },
  tileShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.28)' },
  tileLabel: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff', padding: 10 },
  quoteTile: { borderRadius: 14, backgroundColor: '#1C1C1C', padding: 14 },
  quote: { fontFamily: fonts.serif, fontSize: 15.5, lineHeight: 21, color: '#fff' },
  quoteCite: { fontFamily: fonts.regular, fontSize: 12, color: '#9C9C9C' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 22 },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: '#313131', backgroundColor: '#131313', justifyContent: 'center' },
  chipOn: { backgroundColor: '#EDEDED', borderColor: '#EDEDED' },
  chipText: { fontFamily: fonts.regular, fontSize: 13.5, color: '#fff' },
  concept: { marginHorizontal: 22, marginTop: 16, padding: 16, borderRadius: 16, backgroundColor: '#1C1C1C' },
  conceptLabel: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.3, color: '#9C9C9C' },
  conceptTitle: { fontFamily: fonts.serif, fontSize: 22, color: '#fff', marginTop: 6 },
  conceptBody: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, marginTop: 6 },
  related: { fontFamily: fonts.semibold, fontSize: 13, color: colors.gold, marginTop: 10 },
  pName: { fontFamily: fonts.semibold, fontSize: 13, color: '#fff', marginTop: 6 },
  pSub: { fontFamily: fonts.regular, fontSize: 12, color: '#9C9C9C', marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingVertical: 9 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
  passage: { fontFamily: fonts.serif, fontSize: 13.5, lineHeight: 18, color: colors.textSecondary, marginTop: 3 },
  mineIcon: { width: 30, height: 30, borderRadius: 8, borderWidth: 2, backgroundColor: '#161616' },
  empty: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textMuted, marginHorizontal: 22, marginTop: 24 },
});
