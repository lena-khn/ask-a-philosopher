// Saved from reading — matches Figma "Library — Saved passages" (57:94122).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover, HeaderBar, TONE_ORDER } from '@/components/figma';
import { DotGrid } from '@/components/ui';
import { BOOKS, loadBook, sectionOf } from '@/data/books';
import { byId } from '@/data/philosophers';
import { getBookmarks, getHighlights, timeAgo, type Bookmark, type Highlight } from '@/lib/highlights';
import { colors, fonts } from '@/theme/tokens';

type Item = { bookId: string; paragraph: number; createdAt: number; quote: string; color?: string };

export default function Saved() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'highlights' | 'bookmarks'>('highlights');
  const [hl, setHl] = useState<Highlight[]>([]);
  const [bm, setBm] = useState<Bookmark[]>([]);

  useFocusEffect(
    useCallback(() => {
      getHighlights().then(setHl);
      getBookmarks().then(setBm);
    }, []),
  );

  const items: Item[] =
    tab === 'highlights'
      ? hl.map((h) => ({ bookId: h.bookId, paragraph: h.paragraph, createdAt: h.createdAt, quote: h.quote, color: h.color }))
      : bm.map((b) => {
          const book = loadBook(b.bookId);
          const block = book?.paragraphs[b.paragraph];
          return { bookId: b.bookId, paragraph: b.paragraph, createdAt: b.createdAt, quote: block && 'p' in block ? block.p : 'Your bookmarked place' };
        });

  return (
    <View style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40 }}>
        <HeaderBar title="Saved from reading" titleStyle={{ fontSize: 17 }} />
        <View style={s.tabs}>
          {(['highlights', 'bookmarks'] as const).map((t) => (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={s.tab}>
              <Text style={[s.tabText, tab === t && { color: '#fff', fontFamily: fonts.semibold }]}>{t === 'highlights' ? 'Highlights' : 'Bookmarks'}</Text>
              <View style={[s.tabLine, tab === t && { backgroundColor: '#fff' }]} />
            </Pressable>
          ))}
        </View>
        <Text style={s.intro}>
          {tab === 'highlights' ? 'Passages you highlighted while reading. Tap one to go back to that page.' : 'Places you bookmarked. Tap one to continue from there.'}
        </Text>

        <View style={{ gap: 14, paddingHorizontal: 22, marginTop: 16 }}>
          {items.length === 0 && (
            <View style={s.empty}>
              <Text style={s.emptyTitle}>{tab === 'highlights' ? 'No highlights yet' : 'No bookmarks yet'}</Text>
              <Text style={s.emptyText}>
                {tab === 'highlights' ? 'While reading, select some words and choose a colour to highlight them.' : 'While reading, tap the bookmark icon at the bottom to save your place.'}
              </Text>
            </View>
          )}
          {items.map((it) => {
            const meta = BOOKS.find((b) => b.id === it.bookId);
            const book = loadBook(it.bookId);
            if (!meta) return null;
            const author = byId(meta.author)?.name ?? '';
            // Section names are known once the book has been opened on this phone.
            const section = book ? sectionOf(book, it.paragraph) : '';
            return (
              <View key={`${it.bookId}-${it.paragraph}-${it.createdAt}`} style={[s.card, it.color ? { borderLeftWidth: 2, borderLeftColor: it.color } : null]}>
                <View style={s.cardTop}>
                  <BookCover width={30} title={meta.title} author={author} edition="" tone={TONE_ORDER[BOOKS.indexOf(meta) % TONE_ORDER.length]} bookId={meta.id} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.bookTitle}>{meta.title}</Text>
                    <Text style={s.where}>{section ? `${section}, ` : ''}paragraph {it.paragraph + 1}</Text>
                  </View>
                  <Text style={s.when}>{timeAgo(it.createdAt)}</Text>
                </View>
                <Text style={s.quote} numberOfLines={5}>“{it.quote}”</Text>
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/reader/[id]', params: { id: it.bookId, at: String(it.paragraph), mark: '1' } })} style={s.openBtn}>
                  <Text style={s.openText}>Open in book →</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  tabs: { flexDirection: 'row', marginTop: 24, paddingHorizontal: 22 },
  tab: { flex: 1, alignItems: 'center', gap: 10, paddingVertical: 6 },
  tabText: { fontFamily: fonts.medium, fontSize: 14.5, color: '#9C9C9C' },
  tabLine: { height: 1.5, alignSelf: 'stretch', backgroundColor: '#2A2A2A' },
  intro: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, paddingHorizontal: 22, marginTop: 14 },
  card: { backgroundColor: '#1C1C1C', borderRadius: 18, padding: 16, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bookTitle: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff' },
  where: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textMuted, marginTop: 2 },
  when: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  quote: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 24, color: '#F0ECE4' },
  openBtn: { alignSelf: 'flex-start', height: 32, borderRadius: 16, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#131313', borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)', borderLeftColor: 'rgba(255,255,255,0.25)' },
  openText: { fontFamily: fonts.medium, fontSize: 13, color: '#E5E5E5' },
  empty: { backgroundColor: '#161616', borderRadius: 16, borderWidth: 1, borderColor: '#262626', padding: 18 },
  emptyTitle: { fontFamily: fonts.semibold, fontSize: 15, color: '#fff' },
  emptyText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: '#B5B5B5', marginTop: 6 },
});
