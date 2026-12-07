// Search — matches Figma "Search — Start" and "Search — Results" (Search & system states).
// Start: recent searches, an Explore mosaic of themes and quotes, "Search within".
// Results: All / Philosophers / Passages / Books / From you, with a concept card on top.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { bookTitle } from '@/components/discuss-sheet';
import { BackCircle, BookCover, SearchIcon, TONE_ORDER } from '@/components/figma';
import { DotGrid, Portrait } from '@/components/ui';
import { BOOKS, loadBook } from '@/data/books';
import { IDEAS } from '@/data/feed';
import { PHILOSOPHERS, SCHOOL, byId } from '@/data/philosophers';
import { chatParams, listConversations, type ConversationSummary } from '@/lib/chat';
import { getHighlights, type Highlight } from '@/lib/highlights';
import { useScreenInsets } from '@/lib/layout';
import { supabase } from '@/lib/supabase';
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

// Words that say nothing about what someone is looking for ("what is the meaning of life" → meaning, life).
const STOP = new Set(
  'a an and are as at be but by can do does for from how i if in into is it its me my of on or should so than that the their them then there these this to was we what when where which who why will with would you your about'.split(' '),
);
const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The search, ready to match: the whole phrase, its meaningful words, and a pattern for each word. */
function terms(q: string) {
  const all = q
    .trim()
    .toLowerCase()
    .replace(/[“”"‘’.,!?;:()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const kept = all.filter((w) => !STOP.has(w));
  // "virtues" finds "virtue"; short words ("is", "us") and "-ss" words ("happiness") stay as typed.
  const words = (kept.length ? kept : all).map((w) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
  // Each word must start a word in the text: "art" finds "artist" but not "heart".
  const res = words.map((w) => new RegExp(`(?:^|[^a-z0-9\\u00C0-\\u024F])${escapeRe(w)}`, 'i'));
  return { phrase: all.join(' '), words, res };
}
type Terms = ReturnType<typeof terms>;

/**
 * How well an item matches: 0 unless every word appears somewhere. Words in its name or title count
 * most, and the exact phrase there counts most of all.
 */
function score(t: Terms, primary: string, secondary = ''): number {
  if (!t.words.length) return 0;
  const p = primary.toLowerCase();
  const s2 = secondary.toLowerCase();
  let sc = 0;
  for (const re of t.res) {
    if (re.test(p)) sc += 20;
    else if (re.test(s2)) sc += 5;
    else return 0;
  }
  if (t.phrase.length > 2 && p.includes(t.phrase)) sc += p.startsWith(t.phrase) ? 150 : 100;
  else if (t.phrase.length > 2 && s2.includes(t.phrase)) sc += 30;
  return sc;
}
function ranked<T>(items: T[], f: (x: T) => number): T[] {
  return items
    .map((x) => ({ x, s: f(x) }))
    .filter((v) => v.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((v) => v.x);
}

/** Passages in the books on this phone, best first (the exact phrase first). */
function searchPassages(t: Terms, limit = 12): { list: Passage[]; total: number } {
  const hits: { p: Passage; s: number }[] = [];
  for (const meta of BOOKS) {
    const book = loadBook(meta.id); // bundled books and any book opened this session
    if (!book) continue;
    book.paragraphs.forEach((p, i) => {
      if (!('p' in p)) return;
      const s = score(t, p.p);
      if (s > 0) hits.push({ p: { bookId: meta.id, title: meta.title, authorId: meta.author, paragraph: i, text: p.p }, s });
    });
  }
  hits.sort((a, b) => b.s - a.s);
  return { list: hits.slice(0, limit).map((h) => h.p), total: hits.length };
}

function snippet(text: string, t: Terms) {
  const m = t.res.length ? t.res[0].exec(text) : null;
  const i = m ? m.index : 0;
  const start = Math.max(0, i - 60);
  return (start > 0 ? '…' : '') + text.slice(start, start + 170) + (text.length > start + 170 ? '…' : '');
}

export default function Search() {
  const insets = useScreenInsets();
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

  const t = useMemo(() => terms(q), [q]);
  const words = t.words;
  const concept = useMemo(() => ranked(IDEAS, (i) => score(t, i.title, `${i.school} ${i.body}`))[0], [t]);
  const people = useMemo(() => ranked(PHILOSOPHERS, (p) => score(t, p.name, `${SCHOOL[p.id]} ${(p.tags ?? []).join(' ')} ${p.tagline}`)), [t]);
  const books = useMemo(
    () =>
      ranked(BOOKS, (b) =>
        score(t, `${b.title} ${b.writtenBy ?? ''} ${byId(b.author)?.name ?? ''}`, `${b.translator ?? ''} ${b.featuring.map((f) => `${byId(f)?.name} ${(byId(f)?.tags ?? []).join(' ')}`).join(' ')}`),
      ).slice(0, 12),
    [t],
  );
  const local = useMemo(() => (words.length ? searchPassages(t) : { list: [], total: 0 }), [t, words.length]);

  // Every book in the library, searched on the server (a moment after typing stops).
  const [remote, setRemote] = useState<{ q: string; list: Passage[] }>({ q: '', list: [] });
  useEffect(() => {
    const term = q.trim();
    if (term.length < 3) return;
    const timer = setTimeout(() => {
      supabase
        .rpc('search_all_passages', { p_query: term, p_limit: 20 })
        .then(({ data }) => {
          const rows = (data ?? []) as { book_id: string; paragraph: number; content: string }[];
          const list = rows.flatMap((r) => {
            const meta = BOOKS.find((b) => b.id === r.book_id);
            return meta ? [{ bookId: r.book_id, title: meta.title, authorId: meta.author, paragraph: r.paragraph, text: r.content }] : [];
          });
          setRemote({ q: term, list });
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);

  // The exact phrase on this phone first, then the server's best matches, then the rest.
  const passages = useMemo(() => {
    const server = remote.q === q.trim() ? remote.list : [];
    const phrase = local.list.filter((p) => t.phrase.length > 2 && p.text.toLowerCase().includes(t.phrase));
    const seen = new Set<string>();
    const list = [...phrase, ...server, ...local.list].filter((p) => {
      const k = `${p.bookId}:${p.paragraph}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { list, total: Math.max(list.length, local.total) };
  }, [remote, local, q, t]);
  const fromYou = useMemo(
    () => ({
      hl: mine.hl.filter((h) => score(t, h.quote) > 0).slice(0, 4),
      chats: mine.chats.filter((c) => score(t, `${byId(c.philosopherId)?.name} ${c.last.text}`) > 0).slice(0, 4),
    }),
    [t, mine],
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
                      <Text style={s.passage} numberOfLines={3}>{snippet(p.text, t)}</Text>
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
                  <Pressable key={c.threadId} accessibilityRole="button" onPress={() => router.push({ pathname: '/chat/[id]', params: chatParams(c) })} style={s.row}>
                    <Portrait source={byId(c.philosopherId)!.portrait} size={30} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle}>Chat with {byId(c.philosopherId)?.short}{bookTitle(c.bookId) ? ` · ${bookTitle(c.bookId)}` : ''}</Text>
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
