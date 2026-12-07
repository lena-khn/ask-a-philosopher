// Book page — matches the owner's book detail design: cover + info card, summary, Read / Discuss,
// and the table of contents (Section · Page). Tapping a section opens the reader there.
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useDiscussBook } from '@/components/discuss-sheet';
import { BookCover, HeaderBar, SmallIconCircle, TONE_ORDER, shortTitle } from '@/components/figma';
import { SkeletonLines } from '@/components/skeleton';
import { DotGrid } from '@/components/ui';
import { BOOKS, BOOK_INFO, pagesOf, useBook, type BookMeta } from '@/data/books';
import { contentsOf } from '@/data/contents';
import { coverCredit } from '@/data/covers';
import { byId, type Philosopher } from '@/data/philosophers';
import { useContentWidth, useScreenInsets } from '@/lib/layout';
import { getProgress } from '@/state/storage';
import { colors, fonts } from '@/theme/tokens';

/** A plain description for books without a hand-written one: only what the catalogue knows. */
function autoSummary(meta: BookMeta, author?: Philosopher) {
  if (!author) return 'Free to read, and saved on your phone once opened.';
  const who =
    meta.writtenBy && meta.writtenBy !== author.name
      ? `${meta.writtenBy} on ${author.name}. It is one of the main ways we know what ${author.short} said and did.`
      : `A work by ${author.name} (${author.dates}).`;
  const language = LANGUAGE[meta.language];
  const edition = meta.translator ? ` This edition is translated by ${meta.translator}.` : language ? ` This is the ${language} text.` : '';
  return `${who}${edition} About ${readingTime(meta.minutes)} to read. Once opened, it stays on your phone for reading offline.`;
}
const LANGUAGE: Record<string, string> = { el: 'original Greek', la: 'original Latin', de: 'original German', fr: 'original French', da: 'original Danish', zh: 'original Chinese', it: 'original Italian' };
const readingTime = (m: number) => (m < 90 ? `${Math.max(5, Math.round(m / 5) * 5)} minutes` : `${Math.round(m / 60)} hours`);

export default function BookPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useScreenInsets();
  const { width } = useContentWidth();
  const [started, setStarted] = useState(false);
  useFocusEffect(
    useCallback(() => {
      getProgress(id).then((p) => setStarted(!!p && p.paragraph > 3));
    }, [id]),
  );
  const meta = BOOKS.find((b) => b.id === id);
  const loaded = useBook(id);
  const discussBook = useDiscussBook(meta?.author, meta?.id);
  if (!meta) return null;
  const book = loaded || null;
  const author = byId(meta.author);
  const info = BOOK_INFO[meta.id];
  const total = book ? pagesOf(book).total : Math.max(1, Math.round((meta.minutes * 230) / 300));
  const contents = book ? contentsOf(book) : [];
  const featuring = meta.featuring.map((f) => byId(f)?.name).filter((n) => n && n !== (meta.writtenBy ?? author?.name));
  const writer = meta.writtenBy ?? author?.name;
  const summary = info?.summary ?? autoSummary(meta, author);
  const credit = coverCredit(meta.id);

  // The design is 402 wide: cover 132 · gap · card 196, side by side. Both grow with the screen.
  const inner = Math.min(width, 640) - 36;
  const coverW = Math.round(inner * 0.405);
  const coverH = Math.round((coverW * 202) / 132);

  return (
    <View style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40, maxWidth: 640, width: '100%', alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
        <HeaderBar
          title={author?.name ?? ''}
          right={
            <SmallIconCircle label="Notifications" onPress={() => router.push('/notifications')}>
              <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M3 8.6V5.4a3 3 0 016 0v3.2l.9.9H2.1L3 8.6zM5 10.8h2" stroke="#E6E6E6" strokeWidth={1.1} fill="none" strokeLinecap="round" /></Svg>
            </SmallIconCircle>
          }
        />
        <Text style={s.bookTitle} numberOfLines={3}>{meta.title}</Text>

        <View style={s.topRow}>
          <View style={{ width: coverW }}>
            <BookCover width={coverW} title={meta.title} author={writer ?? ''} edition={meta.translator ? `tr. ${meta.translator}` : ''} tone={TONE_ORDER[BOOKS.indexOf(meta) % TONE_ORDER.length]} bookId={meta.id} />
            {!!credit && <Text style={s.coverNote}>Cover: {credit}</Text>}
          </View>
          <View style={[s.info, { height: Math.max(coverH, 220) }]}>
            <Text style={s.infoTitle} numberOfLines={2}>{shortTitle(meta.title)}</Text>
            <Text style={s.infoAuthor} numberOfLines={2}>
              Author: {writer}
              {featuring.length ? ` • Featuring ${featuring.join(', ')}` : ''}
            </Text>
            <Text style={s.infoPages} numberOfLines={2}>About {total} pages{meta.translator ? ` · tr. ${meta.translator}` : ''}</Text>
            <Text style={s.summaryHead}>Summary</Text>
            <ScrollView style={s.summaryBox} nestedScrollEnabled showsVerticalScrollIndicator>
              <Text style={s.summary}>{summary}</Text>
            </ScrollView>
          </View>
        </View>

        {/* Full-width buttons under the cover, so their labels always fit on one line. */}
        <View style={s.btnRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={started ? 'Continue reading' : 'Read the book'} onPress={() => router.push({ pathname: '/reader/[id]', params: { id: meta.id } })} style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.85 }]}>
            <LinearGradient colors={colors.primaryGradient} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.bigBtn}>
              <Text style={[s.bigBtnText, { color: '#1E1E1E' }]} numberOfLines={1}>{started ? 'Continue reading' : 'Read the book'}</Text>
            </LinearGradient>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Discuss this book"
            onPress={discussBook.discuss}
            style={({ pressed }) => [s.bigBtn, s.darkBtn, { flex: 1 }, pressed && { opacity: 0.85 }]}>
            <Text style={[s.bigBtnText, { color: '#E5E5E5' }]} numberOfLines={1}>Discuss this book</Text>
          </Pressable>
        </View>

        <View style={s.table}>
          <View style={s.tableHead}>
            <Text style={s.th}>Section</Text>
            <Text style={s.th}>Page</Text>
          </View>
          {!book && (
            <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
              {loaded === null ? <SkeletonLines lines={6} style={{ alignSelf: 'stretch' }} /> : <Text style={s.td}>Contents will appear once the book is downloaded.</Text>}
            </View>
          )}
          {contents.map((c) => (
            <Pressable
              key={c.paragraph}
              accessibilityRole="button"
              accessibilityLabel={`${c.title}, page ${c.page}`}
              onPress={() => router.push({ pathname: '/reader/[id]', params: { id: meta.id, at: String(c.paragraph) } })}
              style={({ pressed }) => [s.tr, pressed && { backgroundColor: '#1A1A1A' }]}>
              <Text style={s.td} numberOfLines={1}>{c.title}</Text>
              <Text style={s.tdPage}>{c.page}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      {discussBook.sheet}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  coverNote: { fontFamily: fonts.italic, fontSize: 11, lineHeight: 15, color: '#7C7C7C', marginTop: 8 },
  bookTitle: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, color: '#fff', textAlign: 'center', marginTop: 20, paddingHorizontal: 24 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 18, marginTop: 20 },
  info: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: '#313131', backgroundColor: '#121212', padding: 14 },
  infoTitle: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 20, color: '#fff' },
  infoAuthor: { fontFamily: fonts.italic, fontSize: 12.5, lineHeight: 17, color: colors.textSecondary, marginTop: 5 },
  infoPages: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.textSecondary, marginTop: 4 },
  summaryHead: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff', marginTop: 10 },
  summaryBox: { flex: 1, marginTop: 4 },
  summary: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18.5, color: colors.textSecondary, paddingRight: 4 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 18, paddingHorizontal: 18 },
  bigBtn: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  darkBtn: { backgroundColor: '#1F1F1F', borderWidth: 1, borderColor: '#3C3C3C' },
  bigBtnText: { fontFamily: fonts.semibold, fontSize: 15, textAlign: 'center' },
  table: { marginHorizontal: 18, marginTop: 24, borderRadius: 16, borderWidth: 1, borderColor: '#313131', backgroundColor: '#141414', paddingBottom: 10, overflow: 'hidden' },
  tableHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, backgroundColor: '#1C1C1C', marginBottom: 6 },
  th: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff' },
  tr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, minHeight: 46 },
  td: { flex: 1, fontFamily: fonts.regular, fontSize: 15.5, color: colors.textSecondary, paddingRight: 12 },
  tdPage: { fontFamily: fonts.regular, fontSize: 15.5, color: colors.textSecondary },
});
