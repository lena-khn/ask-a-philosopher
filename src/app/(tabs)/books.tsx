// Library — matches Figma "Launch v1 — Library" (142:172764), now with every book in the library.
// Search finds books by title, philosopher, translator or topic ("stoicism", "politics"…).
// The title and search bar stay at the top while the books scroll; tapping Library again goes back to the top.
// Home → Continue → "See all" opens it on the books you're reading.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BookCover, Chip, HeaderBar, SearchIcon, SmallIconCircle, TONE_ORDER } from '@/components/figma';
import { DotGrid } from '@/components/ui';
import { BOOKS, type BookMeta } from '@/data/books';
import { PHILOSOPHERS, byId } from '@/data/philosophers';
import { useContentWidth, useScreenInsets } from '@/lib/layout';
import { onTabRepress, takeReadingListRequest } from '@/lib/tab-events';
import { getProgress, type Progress } from '@/state/storage';
import { colors, fonts } from '@/theme/tokens';

const FILTERS = ['All', 'Popular', 'Currently Reading', 'Finished Reading', 'Original languages'] as const;
type Filter = (typeof FILTERS)[number];
// Short labels so the filters fit on phones.
const CHIP_LABEL: Partial<Record<Filter, string>> = { 'Currently Reading': 'Reading', 'Finished Reading': 'Finished' };

// Well-known starting points, matched by title.
const POPULAR_TITLES = [/^Meditations$/, /^Apology$/, /^The Republic$/, /^Tao Te Ching$/, /^The Enchiridion$/, /^Beyond Good and Evil$/, /^Thus Spake Zarathustra/, /^The Prince/, /^The Dhammapada$/, /Nicomachean ethics/i, /^Symposium$/, /^Ethics/];
const isPopular = (b: BookMeta) => POPULAR_TITLES.some((re) => re.test(b.title));

const LANGUAGE_NAMES: Record<string, string> = { el: 'Greek', la: 'Latin', de: 'German', fr: 'French', da: 'Danish', zh: 'Chinese', it: 'Italian' };

/** Text a book can be found by: title, philosophers, author of the record, translator, schools. */
function searchText(b: BookMeta) {
  const people = b.featuring.map((f) => byId(f)).filter(Boolean);
  return [b.title, b.writtenBy, b.translator, ...people.flatMap((p) => [p!.name, p!.short, ...(p!.tags ?? [])]), LANGUAGE_NAMES[b.language]]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}
// Free philosophers first (in the app's order), then everyone else.
const RANK = new Map<string, number>(PHILOSOPHERS.map((p, i) => [p.id, (p.free ? 0 : 100) + i]));
const INDEX = [...BOOKS]
  .sort((a, b) => (RANK.get(a.author) ?? 999) - (RANK.get(b.author) ?? 999) || Number(!isPopular(a)) - Number(!isPopular(b)) || a.title.localeCompare(b.title))
  .map((b) => ({ book: b, text: searchText(b) }));

export default function Library() {
  const insets = useScreenInsets();
  const { width } = useContentWidth();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const listRef = useRef<FlatList<BookMeta>>(null);
  const toTop = useCallback(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }), []);

  // Tap Library again while on it: back to the top.
  useEffect(() => onTabRepress('books', toTop), [toTop]);

  // Phones: two columns scaled from the Figma layout (402 wide: 44 · 132 · 49 · 132 · 45).
  // Wider screens (large phones in landscape, tablets): three or four columns of the same cover size.
  const cols = width >= 700 ? 4 : width >= 520 ? 3 : 2;
  const k = Math.min(width, 560) / 402;
  const side = cols === 2 ? Math.round(44 * k) : 28;
  const gap = cols === 2 ? Math.round(30 * k) : 24;
  const coverW = Math.floor((width - side * 2 - gap * (cols - 1)) / cols);

  useFocusEffect(
    useCallback(() => {
      // Home's "See all" under Continue asks for the books being read.
      if (takeReadingListRequest()) {
        setFilter('Currently Reading');
        setQuery('');
        toTop();
      }
      Promise.all(BOOKS.map((b) => getProgress(b.id))).then((list) => {
        const map: Record<string, Progress> = {};
        list.forEach((p) => p && (map[p.bookId] = p));
        setProgress(map);
      });
    }, [toTop]),
  );

  const pct = useCallback((id: string) => {
    const p = progress[id];
    return p ? Math.round(((p.paragraph + 1) / p.total) * 100) : 0;
  }, [progress]);

  const books = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return INDEX.filter(({ book: b, text }) => {
      if (words.length && !words.every((w) => text.includes(w.replace(/s$/, '')))) return false;
      if (filter === 'Original languages') return b.language !== 'en';
      // Your own reading shows every book, original languages too.
      if (filter === 'Currently Reading') return pct(b.id) > 0 && pct(b.id) < 98;
      if (filter === 'Finished Reading') return pct(b.id) >= 98;
      if (!words.length && b.language !== 'en') return false; // originals appear when searched or filtered
      if (filter === 'Popular') return isPopular(b);
      return true;
    }).map((x) => x.book);
  }, [query, filter, pct]);

  // Stays at the top while scrolling.
  const top = (
    <View style={[s.top, { paddingTop: insets.top + 14 }]}>
      <HeaderBar
        back={false}
        title="Library"
        right={
          <SmallIconCircle label="Saved from reading" onPress={() => router.push('/saved')}>
            <Svg width={10} height={12} viewBox="0 0 10 12"><Path d="M1.5 1.2h7v9.6L5 8.6 1.5 10.8z" stroke="#E6E6E6" strokeWidth={1} fill="none" strokeLinejoin="round" /></Svg>
          </SmallIconCircle>
        }
      />
      <View style={[s.search, { marginHorizontal: side }]}>
        <SearchIcon />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search books or philosophers"
          placeholderTextColor="rgba(255,255,255,0.29)"
          accessibilityLabel="Search books, philosophers or topics"
          autoCorrect={false}
          style={s.searchInput}
        />
        {!!query && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={10}>
            <Text style={{ color: '#9C9C9C', fontSize: 15.5 }}>✕</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  const header = (
    <View>
      {/* Filters in one row; slide sideways for the rest. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll} contentContainerStyle={[s.chips, { paddingHorizontal: side }]}>
        {FILTERS.map((f) => (
          <Chip key={f} size="md" label={CHIP_LABEL[f] ?? f} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </ScrollView>
      <Text style={[s.count, { marginLeft: side }]}>
        {books.length} {books.length === 1 ? 'book' : 'books'}
        {query ? ` for “${query.trim()}”` : ''}
      </Text>
    </View>
  );

  return (
    <View style={s.screen}>
      <DotGrid />
      {top}
      <FlatList
        ref={listRef}
        data={books}
        keyExtractor={(b) => b.id}
        key={cols} // a FlatList can't change its number of columns in place
        numColumns={cols}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        windowSize={7}
        columnWrapperStyle={{ paddingHorizontal: side, gap, marginBottom: 26 }}
        contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
        ListEmptyComponent={<Text style={[s.empty, { marginHorizontal: side }]}>No books match. Try a title, a philosopher (e.g. “Seneca”) or a topic (e.g. “stoicism”).</Text>}
        renderItem={({ item: b }) => {
          const author = byId(b.author);
          const p = pct(b.id);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${b.title} by ${b.writtenBy ?? author?.name}`}
              onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.id } })}
              style={({ pressed }) => [{ width: coverW }, pressed && { opacity: 0.85 }]}>
              <BookCover width={coverW} title={b.title} author={b.writtenBy ?? author?.name ?? ''} edition={b.translator ? `tr. ${b.translator}` : ''} tone={TONE_ORDER[BOOKS.indexOf(b) % TONE_ORDER.length]} bookId={b.id} />
              <Text style={s.title} numberOfLines={1}>{b.title}</Text>
              <Text style={s.author} numberOfLines={1}>
                Author: {b.writtenBy ?? author?.name}
                {b.language !== 'en' ? ` · ${LANGUAGE_NAMES[b.language] ?? b.language}` : ''}
              </Text>
              {p > 0 && (
                <View style={s.progressRow}>
                  <View style={s.bar}><View style={[s.barFill, { width: `${p}%` }]} /></View>
                  <Text style={s.pct}>{p}%</Text>
                </View>
              )}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { backgroundColor: colors.background, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#1A1A1A' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 49, borderRadius: 62, backgroundColor: '#1C1C1C', marginTop: 18, paddingHorizontal: 20 },
  searchInput: { flex: 1, height: 46, color: '#fff', fontFamily: fonts.medium, fontSize: 13, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  chipScroll: { flexGrow: 0, marginTop: 14 },
  chips: { flexDirection: 'row', gap: 8 },
  count: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 18, marginBottom: 14 },
  title: { fontFamily: fonts.semibold, fontSize: 12, color: '#fff', marginTop: 10 },
  author: { fontFamily: fonts.italic, fontSize: 12, color: colors.textSecondary, marginTop: 6 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#3C3C3C', overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: '#EDEDED' },
  pct: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  empty: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textMuted },
});
