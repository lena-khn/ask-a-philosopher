// Home — matches Figma "Home v2" (node 17:20752): sizes, spacing and colours are taken from the design.
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { DotGrid, Portrait } from '@/components/ui';
import { BookCover, TONE_ORDER } from '@/components/figma';
import { BOOKS, loadBook } from '@/data/books';
import { FeedCard } from '@/components/feed-card';
import { ART, getDailyPassage } from '@/data/daily';
import { feedPage, type FeedItem } from '@/data/feed';
import { PHILOSOPHERS, byId } from '@/data/philosophers';
import { addHighlight, getHighlights, removeHighlight } from '@/lib/highlights';
import { useContentWidth, useScreenInsets } from '@/lib/layout';
import { shownName, useProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import { onTabRepress, requestReadingList } from '@/lib/tab-events';
import { getProgress, type Progress } from '@/state/storage';
import { cardGradient, colors, fonts, innerHighlight } from '@/theme/tokens';

const PAD = 22;

/** Dark gradient card with the 1px #313131 border used throughout Home. */
function GradientCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <LinearGradient {...cardGradient} style={[s.card, style]}>
      {children}
    </LinearGradient>
  );
}

function HeaderIcon({ kind, label, onPress }: { kind: 'search' | 'bell' | 'menu'; label: string; onPress?: () => void }) {
  const p = { stroke: '#E6E6E6', strokeWidth: 1.1, fill: 'none', strokeLinecap: 'round' as const };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={s.headerIcon}>
      <Svg width={18} height={18} viewBox="0 0 12 12">
        {kind === 'search' && (
          <>
            <Circle cx={5.2} cy={5.2} r={3.6} {...p} />
            <Path d="M8 8l2.6 2.6" {...p} />
          </>
        )}
        {kind === 'bell' && <Path d="M3 8.6V5.4a3 3 0 016 0v3.2l.9.9H2.1L3 8.6zM5 10.8h2" {...p} />}
        {kind === 'menu' && <Path d="M2.5 3.5h7M2.5 6h7M2.5 8.5h7" {...p} />}
      </Svg>
    </Pressable>
  );
}

function SmallCircleButton({ label, children, onPress, active }: { label: string; children: ReactNode; onPress: () => void; active?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} hitSlop={10} style={[s.smallCircle, innerHighlight, active && { backgroundColor: '#3A3A3A' }]}>
      {children}
    </Pressable>
  );
}

/** Full name over two lines, so it stays inside the round photo: "Marcus / Aurelius". */
const stacked = (name: string) => name.replace(' ', '\n');

export default function Home() {
  const insets = useScreenInsets();
  const { width } = useContentWidth();
  const daily = useMemo(() => getDailyPassage(), []);
  // Discover feed: a new order every time the app opens; pull down for more on top, scroll for endless more.
  const [feed, setFeed] = useState<FeedItem[]>(() => {
    const seed = Date.now() % 1_000_000;
    return [...feedPage(seed, 0), ...feedPage(seed, 1)];
  });
  const [feedSeed] = useState(() => Date.now() % 1_000_000);
  const [pages, setPages] = useState(2);
  const [refreshing, setRefreshing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const listRef = useRef<FlatList<FeedItem>>(null);
  const [dailySaved, setDailySaved] = useState(false);
  const [toast, setToast] = useState('');
  const [stoic, setStoic] = useState<Progress | null>(null);
  // Scrolled past the greeting: a dark bar appears behind the header icons, which always stay in reach.
  const [scrolled, setScrolled] = useState(false);
  const loadMore = useCallback(() => {
    setFeed((f) => [...f, ...feedPage(feedSeed, pages)]);
    setPages((n) => n + 1);
  }, [feedSeed, pages]);
  const refresh = useCallback(() => {
    setRefreshing(true);
    const fresh = feedPage((Date.now() % 1_000_000) + 17, 0);
    setFeed((f) => [...fresh, ...f]);
    setTimeout(() => setRefreshing(false), 400);
  }, []);
  // Tap Home again: jump to the top and load fresh Discover items.
  useEffect(
    () =>
      onTabRepress('home', () => {
        // Jump first: adding items on top would cancel an animated scroll.
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
        refresh();
      }),
    [refresh],
  );
  const author = daily ? byId(daily.authorId) : undefined;
  // The shared profile: updates as soon as the name is changed in Edit profile.
  const name = shownName(useProfile().name);
  const [reading, setReading] = useState<Progress[]>([]);

  useFocusEffect(
    useCallback(() => {
      Promise.all(BOOKS.map((b) => getProgress(b.id))).then((list) => {
        const read = list.filter((p): p is Progress => !!p).sort((a, b) => b.updatedAt - a.updatedAt);
        setReading(read);
        setStoic(read.find((r) => r.bookId === 'enchiridion') ?? null);
      });
      if (daily) getHighlights().then((hs) => setDailySaved(hs.some((h) => h.bookId === daily.bookId && h.paragraph === daily.paragraph && h.quote === daily.quote)));
    }, [daily]),
  );

  function flash(t: string) {
    setToast(t);
    setTimeout(() => setToast(''), 1800);
  }

  /** Save today's passage as a highlight in its book (it then shows in Saved and in the reader). */
  async function saveDaily() {
    if (!daily) return;
    if (dailySaved) {
      const h = (await getHighlights()).find((x) => x.bookId === daily.bookId && x.paragraph === daily.paragraph && x.quote === daily.quote);
      if (h) await removeHighlight(h.id);
      setDailySaved(false);
      flash('Removed from your highlights');
      return;
    }
    const block = loadBook(daily.bookId)?.paragraphs[daily.paragraph];
    const start = block && 'p' in block ? block.p.indexOf(daily.quote) : -1;
    if (start < 0) return;
    await addHighlight(daily.bookId, daily.paragraph, start, start + daily.quote.length, daily.quote, '#D6AA5A');
    setDailySaved(true);
    flash('Saved to your highlights');
  }

  async function shareDaily() {
    if (!daily) return;
    const a = byId(daily.authorId);
    const text = `“${daily.quote}”\n— ${a?.name}, ${daily.cite}`;
    if (Platform.OS === 'web' && !(navigator as { share?: unknown }).share) {
      await Clipboard.setStringAsync(text);
      flash('Copied to share');
    } else Share.share({ message: text }).catch(() => {});
  }

  const free = PHILOSOPHERS.filter((p) => p.free);
  const openReader = (id: string, at?: number) => router.push({ pathname: '/reader/[id]', params: at != null ? { id, at: String(at), mark: '1' } : { id } });
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/^(\w+)/, '$1,');

  return (
    <View style={s.screen}>
      <DotGrid />
      <FlatList
        ref={listRef}
        data={feed}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => <FeedCard item={item} />}
        onEndReached={loadMore}
        onEndReachedThreshold={1.5}
        initialNumToRender={4}
        windowSize={7}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#9C9C9C" colors={['#9C9C9C']} progressBackgroundColor="#1C1C1C" />}
        contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 110 + insets.bottom }}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > 40;
          if (past !== scrolled) setScrolled(past);
        }}
        scrollEventThrottle={64}
        ListFooterComponent={<ActivityIndicator color="#5A5A5A" style={{ marginVertical: 24 }} />}
        ListHeaderComponent={
          <View>
        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.hello}>Hello</Text>
            <Text style={s.name}>{name ? `${name}!` : ' '}</Text>
          </View>
          {/* Room for the header icons, which float above the list (below) so they stay while scrolling. */}
          <View style={s.headerIconsSpace} />
        </View>

        {/* Philosophers */}
        <View style={[s.rowBetween, { marginTop: 22, paddingLeft: 20, paddingRight: 20 }]}>
          <Text style={s.sectionSmall}>Who would you like to talk to?</Text>
          <Text style={s.seeAll} onPress={() => router.push('/philosophers')}>See all</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.portraits}>
          {free.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Talk to ${p.name}`} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id: p.id } })}>
              <Portrait source={p.portrait} size={118} />
              <Text style={s.portraitName} numberOfLines={2}>{stacked(p.name)}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Daily passage */}
        {daily && author && (
          <GradientCard style={{ marginTop: 22, marginHorizontal: PAD, padding: 19, paddingBottom: 17 }}>
            <View style={s.rowBetween}>
              <Text style={s.eyebrow}>DAILY PASSAGE</Text>
              <Text style={s.date}>{date}</Text>
            </View>
            <Image source={ART[daily.art].source} style={[s.dailyArt, { height: Math.round(Math.min(230, Math.max(120, width * 0.3))) }]} contentFit="cover" />
            <Text style={s.artCaption}>{ART[daily.art].caption}</Text>
            <View style={s.quoteRow}>
              <Portrait source={author.portrait} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={s.quote}>“{daily.quote}”</Text>
                <Text style={s.cite}>{author.short} · {daily.cite}</Text>
              </View>
            </View>
            <View style={s.divider} />
            <View style={s.reflectRow}>
              <Text style={[s.reflectTitle, { flex: 1 }]}>Reflect</Text>
              <SmallCircleButton label={dailySaved ? 'Remove from highlights' : 'Save passage'} onPress={saveDaily} active={dailySaved}>
                <Svg width={16} height={17} viewBox="0 0 10 11"><Path d="M2 1.2h6v8.4L5 7.6 2 9.6z" stroke="#E6E6E6" strokeWidth={1} fill="none" strokeLinejoin="round" /></Svg>
              </SmallCircleButton>
              <SmallCircleButton label="Share passage" onPress={shareDaily}>
                <Svg width={17} height={17} viewBox="0 0 11 11"><Path d="M5.5 7V1.4M3.2 3.6l2.3-2.3 2.3 2.3M2 6v3.4h7V6" stroke="#E6E6E6" strokeWidth={1} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
              </SmallCircleButton>
            </View>
            <Text style={s.reflectText}>{daily.question}</Text>
            <View style={s.actions}>
              <Pressable accessibilityRole="button" onPress={() => openReader(daily.bookId, daily.paragraph)} style={{ flex: 1 }}>
                <LinearGradient colors={colors.primaryGradient} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.readBtn}>
                  <Text style={s.readBtnText}>Read in context</Text>
                </LinearGradient>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/chat/[id]', params: { id: author.id } })} style={[s.discussBtn, innerHighlight, { flex: 1 }]}>
                <Text style={s.discussText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Discuss with {author.short}</Text>
              </Pressable>
            </View>
          </GradientCard>
        )}

        {/* Journey */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={stoic ? 'Continue with the Stoics: Epictetus, the Handbook' : 'Start with the Stoics: Epictetus, the Handbook'}
          onPress={() => openReader('enchiridion')}
          style={s.journey}>
          <Image source={ART.deathOfSocrates.source} style={s.journeyArt} contentFit="cover" contentPosition={{ left: '35%', top: '20%' }} />
          <View style={{ flex: 1 }}>
            <Text style={s.journeyEyebrow}>{stoic ? `WITH THE STOICS · ${Math.round(((stoic.paragraph + 1) / stoic.total) * 100)}% READ` : 'START WITH THE STOICS'}</Text>
            <Text style={s.journeyTitle}>Epictetus, the Handbook</Text>
            <Text style={s.journeySub}>{stoic ? 'Continue where you left off' : 'Begins with what is in your power'}</Text>
            <View style={s.segments}>
              {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                const done = stoic ? Math.floor(((stoic.paragraph + 1) / stoic.total) * 7) : 0;
                return <View key={i} style={[s.segment, { backgroundColor: i < done ? '#EDEDED' : i === done ? colors.gold : '#3C3C3C' }]} />;
              })}
            </View>
          </View>
          <Text style={s.chevron}>›</Text>
        </Pressable>

        {/* Continue */}
        <View style={[s.rowBetween, { marginTop: 12, paddingLeft: 22, paddingRight: 21 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Svg width={7} height={7} viewBox="0 0 8 8"><Path d="M6.6 3.4A2.8 2.8 0 104 6.8" stroke="#F4F4F4" strokeWidth={0.9} fill="none" strokeLinecap="round" /><Path d="M6.9 1.6v2H4.9" stroke="#F4F4F4" strokeWidth={0.9} fill="none" strokeLinecap="round" /></Svg>
            <Text style={s.section}>Continue</Text>
          </View>
          {/* The books you're reading (Library with the Reading filter), not the whole library. */}
          <Text
            style={s.seeAll}
            onPress={() => {
              requestReadingList();
              router.push('/books');
            }}>
            See all
          </Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.continueRow}>
          {(reading.length ? reading : [{ bookId: 'meditations', paragraph: 0, total: 1, updatedAt: 0 }]).map((p, i) => {
            const b = BOOKS.find((x) => x.id === p.bookId);
            if (!b) return null;
            const pct = p.updatedAt ? Math.min(100, Math.max(1, Math.round(((p.paragraph + 1) / p.total) * 100))) : 0;
            return (
              <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`Continue ${b.title}`} onPress={() => openReader(b.id)}>
                <GradientCard style={s.continueCard}>
                  <BookCover width={54} title={b.title} author={b.writtenBy ?? byId(b.author)?.name ?? ''} edition={b.translator ? `tr. ${b.translator}` : ''} tone={TONE_ORDER[BOOKS.indexOf(b) % TONE_ORDER.length]} bookId={b.id} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.contTitle} numberOfLines={1}>{b.title}</Text>
                    <Text style={s.contSub} numberOfLines={1}>Author: {b.writtenBy ?? byId(b.author)?.name}</Text>
                    <Text style={s.contMeta}>{pct ? `${pct}% read` : 'Not started'}</Text>
                    <LinearGradient colors={colors.primaryGradient} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.contBtn}>
                      <Text style={s.contBtnText}>{pct ? 'Continue' : 'Start'}</Text>
                    </LinearGradient>
                  </View>
                </GradientCard>
              </Pressable>
            );
          })}
        </ScrollView>

            {/* Discover */}
            <View style={[s.rowBetween, { marginTop: 27, paddingLeft: 20, paddingRight: 20 }]}>
              <Text style={s.section}>Discover</Text>
              <Text style={s.seeAll} onPress={refresh}>Refresh</Text>
            </View>
          </View>
        }
      />
      <View pointerEvents="none" style={[s.headerBar, { height: insets.top + 14 + 3 + 40 + 10 }, !scrolled && { opacity: 0 }]} />
      <View style={[s.headerIcons, s.headerIconsFixed, { top: insets.top + 14 + 3 }]}>
        <HeaderIcon kind="search" label="Search" onPress={() => router.push('/search')} />
        <HeaderIcon kind="bell" label="Notifications" onPress={() => router.push('/notifications')} />
        <HeaderIcon kind="menu" label="Menu" onPress={() => setMenuOpen(true)} />
      </View>
      {!!toast && (
        <View pointerEvents="none" style={[s.toast, { bottom: insets.bottom + 110 }]}>
          <Text style={s.toastText}>{toast}</Text>
        </View>
      )}

      {menuOpen && (
        <>
          <Pressable accessibilityLabel="Close menu" onPress={() => setMenuOpen(false)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} />
          <View style={[s.menu, { paddingBottom: 96 + insets.bottom }]}>
            <View style={s.menuHandle} />
            {(
              [
                ['Philosophers', '/philosophers'],
                ['Search', '/search'],
                ['Library', '/books'],
                ['Saved from reading', '/saved'],
                ['Chats & groups', '/chat'],
                ['Notifications', '/notifications'],
                ['Profile', '/profile'],
              ] as const
            ).map(([label, href]) => (
              <Pressable
                key={href}
                accessibilityRole="button"
                onPress={() => {
                  setMenuOpen(false);
                  router.push(href);
                }}
                style={({ pressed }) => [s.menuItem, pressed && { backgroundColor: '#222' }]}>
                <Text style={s.menuText}>{label}</Text>
                <Text style={s.menuArrow}>›</Text>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" onPress={() => supabase.auth.signOut()} style={s.menuItem}>
              <Text style={[s.menuText, { color: colors.dangerText }]}>Log out</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  menu: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#1A1A1A', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: '#313131', paddingHorizontal: 14, paddingTop: 10 },
  menuHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#3C3C3C', alignSelf: 'center', marginBottom: 10 },
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 12, borderRadius: 12 },
  menuText: { fontFamily: fonts.medium, fontSize: 15.5, color: '#fff' },
  menuArrow: { fontFamily: fonts.medium, fontSize: 18, color: '#6A6A6A' },
  screen: { flex: 1, backgroundColor: colors.background },
  card: { borderRadius: 15, borderWidth: 1, borderColor: '#313131', overflow: 'hidden' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingLeft: 20, paddingRight: 20 },
  hello: { fontFamily: fonts.extralight, fontSize: 17.6, color: '#fff', lineHeight: 22 },
  name: { fontFamily: fonts.semibold, fontSize: 24, color: '#fff', lineHeight: 30 },
  headerIcons: { flexDirection: 'row', gap: 10 },
  headerIconsSpace: { width: 140, height: 43 },
  headerIconsFixed: { position: 'absolute', right: 20 },
  headerBar: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: 'rgba(14,14,14,0.94)', borderBottomWidth: 1, borderBottomColor: '#1E1E1E' },
  headerIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1E1E1E', borderWidth: 1, borderColor: '#2E2E2E', alignItems: 'center', justifyContent: 'center' },

  sectionSmall: { fontFamily: fonts.regular, fontSize: 12.5, color: '#fff' },
  seeAll: { fontFamily: fonts.regular, fontSize: 12, color: 'rgba(255,255,255,0.5)', padding: 4 },
  portraits: { paddingLeft: 20, paddingRight: 20, gap: 10, marginTop: 24 },
  // Inside the round photo: at this height the circle is about 90 wide.
  portraitName: { position: 'absolute', bottom: 17, left: 17, right: 17, textAlign: 'center', fontFamily: fonts.semibold, fontSize: 12, lineHeight: 14.5, color: '#fff', textShadowColor: 'rgba(0,0,0,0.75)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } },

  eyebrow: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: colors.textMuted },
  date: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  dailyArt: { width: '100%', height: 120, borderRadius: 10, marginTop: 10 },
  artCaption: { fontFamily: fonts.italic, fontSize: 12, color: '#787878', marginTop: 10 },
  quoteRow: { flexDirection: 'row', gap: 12, marginTop: 10 },
  quote: { fontFamily: fonts.serif, fontSize: 18, lineHeight: 24, color: '#fff' },
  cite: { fontFamily: fonts.italic, fontSize: 12, color: colors.textSecondary, marginTop: 6 },
  divider: { height: 1, backgroundColor: '#313131', marginTop: 10, marginBottom: 10 },
  reflectTitle: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
  reflectText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, marginTop: 4 },
  reflectRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  readBtn: { height: 40, borderRadius: 20, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  readBtnText: { fontFamily: fonts.semibold, fontSize: 14, color: '#1E1E1E' },
  discussBtn: { height: 40, borderRadius: 20, paddingHorizontal: 8, backgroundColor: '#131313', alignItems: 'center', justifyContent: 'center' },
  discussText: { fontFamily: fonts.medium, fontSize: 14, color: '#E5E5E5' },
  smallCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#131313', alignItems: 'center', justifyContent: 'center' },

  journey: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1C1C1C', borderRadius: 16, padding: 12, marginHorizontal: PAD, marginTop: 16 },
  journeyArt: { width: 56, height: 72, borderRadius: 10 },
  journeyEyebrow: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: colors.textMuted },
  journeyTitle: { fontFamily: fonts.serif, fontSize: 17, color: '#fff', marginTop: 4 },
  journeySub: { fontFamily: fonts.regular, fontSize: 12.5, color: '#B4B4B4', marginTop: 4 },
  segments: { flexDirection: 'row', gap: 3, marginTop: 8 },
  segment: { flex: 1, height: 3, borderRadius: 2 },
  chevron: { fontFamily: fonts.medium, fontSize: 20, color: '#C8C8C8', paddingHorizontal: 4 },

  section: { fontFamily: fonts.semibold, fontSize: 17, color: '#F4F4F4' },
  continueRow: { paddingLeft: 23, paddingRight: 22, gap: 11, marginTop: 14 },
  continueCard: { width: 263, height: 111, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18 },
  cover: { width: 54, height: 80, borderRadius: 4, padding: 4, alignItems: 'center', justifyContent: 'center' },
  coverTitle: { fontFamily: fonts.serif, fontSize: 12, lineHeight: 16, color: '#fff', textAlign: 'center' },
  contTitle: { fontFamily: fonts.semibold, fontSize: 13, color: '#fff' },
  contSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  contMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  contBtn: { alignSelf: 'flex-start', marginTop: 6, height: 24, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  contBtnText: { fontFamily: fonts.semibold, fontSize: 12, color: '#1E1E1E' },

  discSource: { fontFamily: fonts.italic, fontSize: 12, color: 'rgba(197,197,197,0.59)' },
  discArt: { width: '100%', height: 167, borderRadius: 15, marginTop: 11 },
  discTitle: { fontFamily: fonts.bold, fontSize: 13.5, color: '#fff', marginTop: 16 },
  discExcerpt: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.textSecondary, marginTop: 9 },
  readMore: { fontFamily: fonts.regular, fontSize: 12, color: '#747474' },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: '#EDEDED', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9 },
  toastText: { fontFamily: fonts.medium, fontSize: 13.5, color: '#0E0E0E' },
});
