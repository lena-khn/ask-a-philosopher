// Reader — matches the Figma "Library & Reader" section:
//   Reader — Selection toolbar (54:90899), Reader — Ask Marcus (55:90899), Reader — Explain simply (55:92599),
//   Reader — Reading settings (55:94250) and Reader — Light mode (108:118197).
// Selecting text: on phones, press and hold a word, then drag the two handles (a magnifier shows the words
// under your finger); with a mouse, select as usual. Then: highlight colours, copy, share, Ask <author>, Explain simply.
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View, type FlatListProps, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useDiscussBook } from '@/components/discuss-sheet';
import { HeaderBar, SmallIconCircle, SparkleIcon } from '@/components/figma';
import { ReaderParagraph, TOUCH_SELECT, snapToWords } from '@/components/reader-paragraph';
import { Skeleton, SkeletonLines } from '@/components/skeleton';
import { Portrait, T } from '@/components/ui';
import { pagesOf, sectionOf, useBook, type Block } from '@/data/books';
import { cleanHeading, contentsOf } from '@/data/contents';
import { byId } from '@/data/philosophers';
import { BusyError, KIND_LABEL, LimitReachedError, appendToConversation, askPhilosopher, makeMsg, type ChatMsg } from '@/lib/chat';
import { HIGHLIGHT_COLORS, addHighlight, getBookmarks, getHighlights, removeHighlight, toggleBookmark, type Bookmark, type Highlight } from '@/lib/highlights';
import { useScreenInsets } from '@/lib/layout';
import { TEXT_SIZES, getProgress, saveProgress, useReaderPrefs } from '@/state/storage';
import { colors, fonts, readerThemes } from '@/theme/tokens';

type ViewableInfo = Parameters<NonNullable<FlatListProps<Block>['onViewableItemsChanged']>>[0];
type Explain = { paragraph: number; text?: string; error?: string; loading: boolean };
type Selection = { paragraph: number; start: number; end: number; highlightId?: string };
const NO_HIGHLIGHTS: Highlight[] = [];
// Must stay the same object for the life of the list.
// Measured against the screen, so paragraphs taller than the screen count too.
const VIEWABILITY = { viewAreaCoveragePercentThreshold: 12 };
/** Earlier paragraphs added above when you scroll up (phones). */
const EARLIER = 24;
const KEEP_PLACE = { minIndexForVisible: 0 };
const isWeb = Platform.OS === 'web';

/** Clears the browser's own text selection after an action (web only). */
function clearDomSelection() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
}

function ToolIcon({ kind, color, filled }: { kind: 'contents' | 'moon' | 'sun' | 'bookmark' | 'search' | 'copy' | 'share' | 'note'; color: string; filled?: boolean }) {
  const p = { stroke: color, strokeWidth: 1.3, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={22} height={22} viewBox="0 0 16 16">
      {kind === 'contents' && <Path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h0M2.5 8h0M2.5 12h0" {...p} />}
      {kind === 'moon' && <Path d="M12.8 9.6A5.4 5.4 0 016.4 3.2a5.4 5.4 0 106.4 6.4z" {...p} />}
      {kind === 'sun' && (
        <>
          <Circle cx={8} cy={8} r={2.8} {...p} />
          <Path d="M8 1.5v1.4M8 13.1v1.4M1.5 8h1.4M13.1 8h1.4M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" {...p} />
        </>
      )}
      {kind === 'bookmark' && <Path d="M4 2.5h8v11L8 10.8 4 13.5z" {...p} fill={filled ? color : 'none'} />}
      {kind === 'search' && (
        <>
          <Circle cx={7} cy={7} r={4.3} {...p} />
          <Path d="M10.3 10.3l3 3" {...p} />
        </>
      )}
      {kind === 'copy' && <Path d="M5.5 5.5h7v8h-7zM3.5 10.5v-8h7" {...p} />}
      {kind === 'share' && <Path d="M8 10V2.5M5.3 5L8 2.3 10.7 5M3.5 8.5v5h9v-5" {...p} />}
      {kind === 'note' && <Path d="M3.5 2.5h9v11h-9zM6 6h4M6 9h4" {...p} />}
    </Svg>
  );
}

export default function Reader() {
  const { id, at, mark } = useLocalSearchParams<{ id: string; at?: string; mark?: string }>();
  // A new place in the same book opens as a fresh screen, so it always lands where it should.
  return <ReaderScreen key={`${id}:${at ?? ''}`} id={id} at={at} mark={mark} />;
}

function ReaderScreen({ id, at, mark }: { id: string; at?: string; mark?: string }) {
  const [attempt, setAttempt] = useState(0);
  const loaded = useBook(id, attempt);
  const book = loaded || undefined;
  const author = book ? byId(book.author) : undefined;
  const [prefs, setPrefs] = useReaderPrefs();
  const [showSettings, setShowSettings] = useState(false);
  const [start, setStart] = useState<number | null>(at && Number.isFinite(Number(at)) ? Math.max(0, Number(at)) : null);
  const [current, setCurrent] = useState(0);
  const [sel, setSel] = useState<Selection | null>(null);
  const [showContents, setShowContents] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [askText, setAskText] = useState<{ paragraph: number; text: string } | null>(null);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [explain, setExplain] = useState<Explain | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const discussBook = useDiscussBook(author?.id, book?.id);
  const insets = useScreenInsets();
  const list = useRef<FlatList<Block>>(null);
  /**
   * Where the list opens. On phones the list simply begins at that paragraph (earlier ones are added above as
   * you scroll up), so it lands exactly, at once. Each jump makes a fresh list.
   */
  const [anchor, setAnchor] = useState<{ index: number; n: number } | null>(null);
  const [base, setBase] = useState(0);
  const [settled, setSettled] = useState(0); // the anchor number that is ready to be seen
  const ready = useRef(false); // reading progress is only saved once the reader has settled
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const explainText = useRef<string | null>(null);
  // "Read in context" and saved passages pass `mark` to show which paragraph they mean.
  const marked = at && mark ? Number(at) : -1;
  const th = readerThemes[prefs.theme];
  const markedRef = useRef(marked);
  useEffect(() => {
    markedRef.current = marked;
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [marked]);
  /** Open the list at a paragraph. */
  function jumpTo(index: number, last: number) {
    const to = Math.max(0, Math.min(index, last));
    ready.current = false;
    setCurrent(to);
    setBase(isWeb ? 0 : to);
    setAnchor((a) => ({ index: to, n: (a?.n ?? 0) + 1 }));
  }

  /** The new list has drawn its first paragraphs: put the right one on top, then show it. */
  function onDrawn(n: number, index: number) {
    if (settled === n) return;
    if (isWeb) {
      const scroller = list.current?.getScrollableNode?.() as unknown as HTMLElement | undefined;
      const el = typeof document === 'undefined' ? null : document.getElementById(`para-${index}`);
      if (scroller && el && index > 0) scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 10;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      ready.current = true;
      setSettled(n);
      // Have the pages just before this one ready above it.
      if (!isWeb) setBase((b) => Math.max(0, b - EARLIER));
    }, 180);
  }
  const pinch = useRef<number | null>(null);
  const [pinching, setPinching] = useState(false);
  const [draggingSel, setDraggingSel] = useState(false); // a selection handle is being dragged
  const touchGap = (e: GestureResponderEvent) => {
    const t = e.nativeEvent.touches;
    return t.length >= 2 ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : 0;
  };
  function onPinchStart(e: GestureResponderEvent) {
    const d = touchGap(e);
    if (!d) return;
    pinch.current = d;
    setPinching(true);
  }
  function onPinchMove(e: GestureResponderEvent) {
    const d = touchGap(e);
    if (!d || !pinch.current) return;
    const ratio = d / pinch.current;
    if (ratio < 1.18 && ratio > 0.85) return;
    const i = TEXT_SIZES.indexOf(size);
    const next = TEXT_SIZES[Math.max(0, Math.min(TEXT_SIZES.length - 1, i + (ratio > 1 ? 1 : -1)))];
    pinch.current = d;
    if (next !== size) setPrefs({ size: next });
  }
  function onPinchEnd(e: GestureResponderEvent) {
    if (e.nativeEvent.touches.length >= 2) return;
    pinch.current = null;
    setPinching(false);
  }
  const size = TEXT_SIZES.reduce((a, b) => (Math.abs(b - prefs.size) < Math.abs(a - prefs.size) ? b : a));

  useEffect(() => {
    if (!book || anchor) return;
    const open = (n: number) => {
      const to = Math.max(0, Math.min(n, book.paragraphs.length - 1));
      setStart(to);
      setCurrent(to);
      setBase(isWeb ? 0 : to);
      setAnchor({ index: to, n: 1 });
    };
    if (start !== null) Promise.resolve(start).then(open);
    else getProgress(book.id).then((p) => open(p?.paragraph ?? 0));
  }, [book, start, anchor]);
  useEffect(() => {
    getHighlights().then(setHighlights);
    getBookmarks().then(setBookmarks);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  // FlatList forbids changing onViewableItemsChanged after mount, so this handler is created
  // exactly once and reads the current book through a ref.
  const bookRef = useRef(book);
  useEffect(() => {
    bookRef.current = book;
  }, [book]);
  const [onViewable] = useState(() => ({ viewableItems }: ViewableInfo) => {
    // Keys are paragraph numbers (the list itself may begin in the middle of the book).
    const first = viewableItems[0] ? Number(viewableItems[0].key) : null;
    const b = bookRef.current;
    if (first == null || !b || !ready.current) return;
    setCurrent(first);
    // Looking up a passage isn't reading on: keep the real reading place until they move away from it.
    if (markedRef.current >= 0 && Math.abs(first - markedRef.current) < 6) return;
    saveProgress({ bookId: b.id, paragraph: first, total: b.paragraphs.length, updatedAt: Date.now() });
  });

  /** A selection made the normal way (press and drag). Snaps to whole words. */
  const onSelect = useCallback(
    (paragraph: number, rawStart: number, rawEnd: number) => {
      const block = book?.paragraphs[paragraph];
      const text = block && 'p' in block ? block.p : '';
      if (rawEnd <= rawStart || !text) {
        // A tap (empty selection) in the selected paragraph closes the toolbar.
        setSel((cur) => (cur && cur.paragraph === paragraph ? null : cur));
        return;
      }
      const { start, end } = snapToWords(text, rawStart, rawEnd);
      if (end <= start) return;
      setExplain(null);
      // Selecting inside an existing highlight targets that highlight (to recolour or remove it).
      const h = highlights.find((x) => x.bookId === book?.id && x.paragraph === paragraph && start >= x.start && end <= x.end);
      setSel(h ? { paragraph, start: h.start, end: h.end, highlightId: h.id } : { paragraph, start, end });
    },
    [book, highlights],
  );
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Web: read the browser selection when the mouse / finger is released.
  useEffect(() => {
    // (Touch screens use the paragraph's own handles instead.)
    if (Platform.OS !== 'web' || TOUCH_SELECT || typeof document === 'undefined') return;
    const handler = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.('[data-reader-ui]')) return; // clicks inside the toolbar / cards
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        setSel(null);
        return;
      }
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const startEl = (node.nodeType === 1 ? (node as HTMLElement) : node.parentElement)?.closest('[data-para]') as HTMLElement | null;
      if (!startEl) return;
      const paragraph = Number(startEl.dataset.para);
      const pre = document.createRange();
      pre.selectNodeContents(startEl);
      pre.setEnd(range.startContainer, range.startOffset);
      const s0 = pre.toString().length;
      const e0 = startEl.contains(range.endContainer) ? s0 + range.toString().length : (startEl.textContent ?? '').length;
      onSelectRef.current(paragraph, s0, e0);
    };
    document.addEventListener('mouseup', handler);
    document.addEventListener('touchend', handler);
    return () => {
      document.removeEventListener('mouseup', handler);
      document.removeEventListener('touchend', handler);
    };
  }, []);

  // Highlights grouped by paragraph, so a paragraph only re-renders when its own highlights change.
  const hlByPara = useMemo(() => {
    const m = new Map<number, Highlight[]>();
    for (const h of highlights) if (h.bookId === book?.id) m.set(h.paragraph, [...(m.get(h.paragraph) ?? []), h]);
    return m;
  }, [highlights, book?.id]);

  if (!book || !author) {
    return (
      <View style={[s.fill, { backgroundColor: colors.background, paddingTop: insets.top + 70, paddingHorizontal: 37 }]}>
        {loaded === null ? (
          <>
            <Skeleton w="45%" h={22} r={8} style={{ alignSelf: 'center', marginBottom: 28 }} />
            <SkeletonLines lines={14} />
            <T v="caption" style={{ marginTop: 22, textAlign: 'center' }}>Opening the book — first time only, then it’s saved for offline reading.</T>
          </>
        ) : (
          <View style={{ alignItems: 'center', gap: 14, marginTop: 120 }}>
            <T v="title">Couldn’t open this book</T>
            <T v="body" style={{ textAlign: 'center' }}>Check your connection and try again.</T>
            <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)} style={s.retry}>
              <Text style={s.retryText}>Try again</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  const paraText = (i: number) => {
    const b = book.paragraphs[i];
    return b && 'p' in b ? b.p : '';
  };
  const bookmarked = bookmarks.some((b) => b.bookId === book.id && b.paragraph === current);
  const { pageOf, total: totalPages } = pagesOf(book);
  const selText = sel ? paraText(sel.paragraph).slice(sel.start, sel.end) : '';
  const selHighlight = sel?.highlightId ? highlights.find((h) => h.id === sel.highlightId) : undefined;

  const last = book.paragraphs.length - 1;
  const place = anchor;
  const cite = `${book.writtenBy ?? author.name}, ${book.title}${book.translator ? ` (tr. ${book.translator})` : ''}`;

  const closeSel = () => {
    setSel(null);
    clearDomSelection();
  };

  async function runExplain(i: number, style: 'normal' | 'simpler' | 'more' = 'normal', passage?: string) {
    setExplain({ paragraph: i, loading: true });
    try {
      const prompt = style === 'simpler' ? 'Explain this passage even more simply, in two short sentences.' : style === 'more' ? 'Explain this passage in more detail, with its context.' : 'Explain this passage in plain modern English.';
      const r = await askPhilosopher({ philosopherId: author!.id, mode: 'explain', history: [{ role: 'user', text: prompt }], context: { bookId: book!.id, paragraph: i, text: passage ?? explainText.current ?? paraText(i) } });
      setExplain({ paragraph: i, loading: false, text: r.reply });
    } catch (e) {
      setExplain({
        paragraph: i,
        loading: false,
        error: e instanceof LimitReachedError ? 'That’s today’s explanations. They’ll be back tomorrow.' : e instanceof BusyError ? 'Too many people are asking right now. Wait a minute, then try again.' : 'No answer came back. Check your internet connection and try again.',
      });
    }
  }

  return (
    <View style={[s.fill, { backgroundColor: th.background }]}>
      {/* readerUi: clicking the header (e.g. Ask) must not clear the text selection first. */}
      <View style={{ paddingTop: insets.top + 14, paddingBottom: 10, backgroundColor: th.background }} {...({ dataSet: { readerUi: '1' } } as object)}>
        <HeaderBar
          title={book.title}
          titleStyle={{ fontFamily: fonts.semibold, fontSize: 18 }}
          tint={{ circle: th.circle, icon: th.icon, text: th.title }}
          right={
            <SmallIconCircle
              label={`Ask ${author.short}`}
              color={th.circle}
              onPress={() => {
                // With text selected, ask about exactly that text (not the paragraph at the top of the screen).
                if (sel && selText) {
                  setAskText({ paragraph: sel.paragraph, text: selText });
                  closeSel();
                }
                setAskOpen(true);
              }}>
              <SparkleIcon color={th.icon} />
            </SmallIconCircle>
          }
        />
        <View style={[s.pageCircle, { backgroundColor: th.circle }]}>
          <Text style={[s.pageText, { color: th.title }]}>
            {pageOf[current] ?? 1}/{totalPages}
          </Text>
        </View>
      </View>

      {place && (
        // Pinch with two fingers to change the text size (apart = bigger, together = smaller).
        <View style={{ flex: 1 }} onTouchStart={onPinchStart} onTouchMove={onPinchMove} onTouchEnd={onPinchEnd} onTouchCancel={onPinchEnd}>
          <FlatList
            key={place.n}
            ref={list}
            data={base ? book.paragraphs.slice(base) : book.paragraphs}
            keyExtractor={(_, i) => String(base + i)}
            maintainVisibleContentPosition={isWeb ? undefined : KEEP_PLACE}
            onStartReached={() => {
              if (!isWeb && base > 0 && settled === place.n) setBase(Math.max(0, base - EARLIER));
            }}
            onStartReachedThreshold={1}
            extraData={[sel, hlByPara, explain, size, prefs.theme]}
            initialNumToRender={isWeb ? place.index + 14 : 10}
            maxToRenderPerBatch={6}
            windowSize={9}
            // Clipping breaks text selection on Android; while two fingers are down, scrolling pauses so a pinch isn't cancelled.
            removeClippedSubviews={false}
            scrollEnabled={!pinching && !draggingSel}
            onContentSizeChange={() => onDrawn(place.n, place.index)}
            onViewableItemsChanged={onViewable}
            viewabilityConfig={VIEWABILITY}
            contentContainerStyle={{ paddingLeft: 22, paddingRight: 22, paddingTop: 4, paddingBottom: 120 + insets.bottom }}
            renderItem={({ item, index: row }) => {
              const index = base + row;
              if ('h' in item) return <Text nativeID={`para-${index}`} style={[s.h, { color: th.heading, fontSize: size * 2, lineHeight: size * 2.4 }]}>{item.h}</Text>;
              const isSel = sel?.paragraph === index;
              const paragraph = (
                <ReaderParagraph
                  text={item.p}
                  index={index}
                  highlights={hlByPara.get(index) ?? NO_HIGHLIGHTS}
                  onNativeSelect={onSelect}
                  selStart={isSel ? sel.start : -1}
                  selEnd={isSel ? sel.end : -1}
                  loupeBg={th.background}
                  onDragging={setDraggingSel}
                  style={{ ...s.p, color: th.text, fontSize: size, lineHeight: Math.round(size * 1.3) }}
                />
              );
              let toolbar: ReactNode = null;
              if (isSel) {
                toolbar = (
                  <View style={s.toolbar} {...({ dataSet: { readerUi: '1' } } as object)}>
                    <View style={s.toolRow}>
                      {HIGHLIGHT_COLORS.map((c) => {
                        const on = selHighlight?.color === c;
                        return (
                          <Pressable
                            key={c}
                            accessibilityRole="button"
                            accessibilityLabel={on ? 'Remove highlight' : `Highlight in colour ${c}`}
                            hitSlop={6}
                            onPress={async () => {
                              if (on && selHighlight) {
                                setHighlights(await removeHighlight(selHighlight.id));
                                setToast('Highlight removed');
                              } else {
                                setHighlights(await addHighlight(book.id, index, sel!.start, sel!.end, selText, c));
                                setToast('Saved to your highlights');
                              }
                              closeSel();
                            }}
                            style={[s.swatchDot, { backgroundColor: c }, on && s.swatchOn]}
                          />
                        );
                      })}
                      <View style={s.vline} />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Copy"
                        hitSlop={6}
                        onPress={async () => {
                          await Clipboard.setStringAsync(`“${selText}” — ${cite}`);
                          setToast('Copied with source');
                          closeSel();
                        }}>
                        <ToolIcon kind="copy" color="#E5E5E5" />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Share"
                        hitSlop={6}
                        onPress={() => {
                          const message = `“${selText}”\n— ${cite}`;
                          // Browsers without a share sheet copy instead.
                          Share.share({ message }).catch(async () => {
                            await Clipboard.setStringAsync(message);
                            setToast('Copied to share');
                          });
                          closeSel();
                        }}>
                        <ToolIcon kind="share" color="#E5E5E5" />
                      </Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel="Select the whole paragraph" hitSlop={6} onPress={() => setSel({ paragraph: index, start: 0, end: item.p.length })}>
                        <Text style={s.aa}>¶</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Text size"
                        hitSlop={6}
                        onPress={() => {
                          closeSel();
                          setShowSettings(true);
                        }}>
                        <Text style={s.aa}>Aa</Text>
                      </Pressable>
                    </View>
                    <Text style={s.selPreview} numberOfLines={1}>“{selText}”</Text>
                    <View style={s.toolRow2}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setAskText({ paragraph: index, text: selText });
                          setAskOpen(true);
                          closeSel();
                        }}
                        style={{ flex: 1 }}>
                        <LinearGradient colors={colors.primaryGradient} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.pill}>
                          <Text style={[s.pillText, { color: '#1E1E1E' }]}>Ask {author.short}</Text>
                        </LinearGradient>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          explainText.current = selText;
                          runExplain(index, 'normal', selText);
                          closeSel();
                        }}
                        style={[s.pill, { flex: 1, backgroundColor: '#131313' }]}>
                        <Text style={[s.pillText, { color: '#E5E5E5', fontFamily: fonts.medium }]}>Explain simply</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              }
              const explainCard =
                explain?.paragraph === index ? (
                  <View style={s.explain} {...({ dataSet: { readerUi: '1' } } as object)}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={s.explainEyebrow}>PLAIN ENGLISH</Text>
                      <View style={s.aiTag}><Text style={s.aiTagText}>AI</Text></View>
                      <View style={{ flex: 1 }} />
                      <Text accessibilityRole="button" style={s.explainAction} onPress={() => setExplain(null)}>Close</Text>
                    </View>
                    {explain.loading ? (
                      <ActivityIndicator color="#9C9C9C" style={{ marginVertical: 12, alignSelf: 'flex-start' }} />
                    ) : (
                      <Text style={s.explainText}>{explain.text ?? explain.error}</Text>
                    )}
                    <Text style={s.explainNote}>An AI explanation, not a quotation. The original passage above is unchanged.</Text>
                    {!!explain.text && (
                      <View style={{ flexDirection: 'row', gap: 16, marginTop: 10 }}>
                        <Text style={s.explainAction} onPress={() => runExplain(index, 'simpler')}>Simpler</Text>
                        <Text style={s.explainAction} onPress={() => runExplain(index, 'more')}>More detail</Text>
                      </View>
                    )}
                  </View>
                ) : null;
              const markStyle = index === marked ? [s.mark, { borderLeftColor: colors.gold }] : undefined;
              // Native: tapping the margins around a paragraph closes the toolbar. (On web the
              // mouse-up handler above does this, so no wrapper that could swallow selections.)
              return Platform.OS === 'web' ? (
                <View nativeID={`para-${index}`} style={markStyle}>
                  {paragraph}
                  {toolbar}
                  {explainCard}
                </View>
              ) : (
                <Pressable onPress={closeSel} accessible={false} style={markStyle}>
                  {paragraph}
                  {toolbar}
                  {explainCard}
                </Pressable>
              );
            }}
          />
          {settled !== place.n && place.index > 0 && (
            <View style={[StyleSheet.absoluteFill, s.veil, { backgroundColor: th.background }]}>
              <ActivityIndicator color={th.heading} />
              <Text style={[s.veilText, { color: th.heading }]}>Opening page {pageOf[place.index] ?? 1}…</Text>
            </View>
          )}
        </View>
      )}

      {toast && (
        <View pointerEvents="none" style={[s.toast, { bottom: 92 + insets.bottom }]}>
          <Text style={s.toastText}>{toast}</Text>
        </View>
      )}

      {/* Soft fade so the book text doesn't show between the floating buttons. */}
      <LinearGradient pointerEvents="none" colors={[`${th.background}00`, th.background]} locations={[0, 0.55]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 110 + insets.bottom }} />
      {/* Bottom toolbar */}
      <View style={[s.bar, { bottom: 26 + insets.bottom }]}>
        <View style={[s.toolPill, { backgroundColor: th.bar }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Contents" onPress={() => setShowContents(true)} style={s.toolBtn}>
            <ToolIcon kind="contents" color={th.icon} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Reading settings" onPress={() => setShowSettings(true)} style={s.toolBtn}>
            <ToolIcon kind={prefs.theme === 'light' ? 'sun' : 'moon'} color={th.icon} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bookmarked ? 'Remove bookmark' : 'Bookmark this place'}
            onPress={async () => {
              setBookmarks(await toggleBookmark(book.id, current));
              setToast(bookmarked ? 'Bookmark removed' : 'Place bookmarked');
            }}
            style={s.toolBtn}>
            <ToolIcon kind="bookmark" color={th.icon} filled={bookmarked} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Search in book" onPress={() => setSearchOpen(true)} style={s.toolBtn}>
            <ToolIcon kind="search" color={th.icon} />
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Discuss with ${author.short}`} onPress={discussBook.discuss} style={[s.discuss, { backgroundColor: th.bar }]}>
          <Text style={[s.discussText, { color: th.title }]}>Discuss</Text>
          <Svg width={18} height={18} viewBox="0 0 14 14">
            <Path d="M7 2.2c3 0 5.2 1.9 5.2 4.3S10 10.8 7 10.8c-.6 0-1.2-.1-1.7-.2L2.6 12l.7-2.3C2.4 8.9 1.8 7.8 1.8 6.5 1.8 4.1 4 2.2 7 2.2z" stroke={th.icon} strokeWidth={1.1} fill="none" strokeLinejoin="round" />
          </Svg>
        </Pressable>
      </View>

      {discussBook.sheet}

      {askOpen && (
        <AskSheet
          authorId={author.id}
          bookId={book.id}
          bookTitle={book.title}
          section={sectionOf(book, askText?.paragraph ?? current)}
          paragraph={askText?.paragraph ?? current}
          passage={askText?.text || paraText(askText?.paragraph ?? current)}
          selected={!!askText?.text}
          onClose={() => {
            setAskOpen(false);
            setAskText(null);
          }}
        />
      )}

      {searchOpen && (
        <KeyboardAvoidingView behavior="padding" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}>
          <Pressable accessibilityLabel="Close search" onPress={() => setSearchOpen(false)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} />
          <View style={[s.sheet, { position: 'relative', flexShrink: 1, paddingBottom: 20 + insets.bottom, maxHeight: '80%' }]}>
            <View style={s.handle} />
            <Text style={s.sheetTitle}>Search in this book</Text>
            <TextInput
              value={findText}
              onChangeText={setFindText}
              autoFocus
              placeholder="A word or phrase…"
              placeholderTextColor="rgba(255,255,255,0.35)"
              accessibilityLabel="Search in this book"
              style={s.findInput}
            />
            {(() => {
              const q = findText.trim().toLowerCase();
              if (q.length < 2) return <Text style={s.findNote}>Type at least two letters.</Text>;
              const hits: { i: number; text: string; at: number }[] = [];
              // Match from the start of a word, so "anger" doesn't find "stranger".
              const re = new RegExp(`(^|[^\\p{L}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'iu');
              book.paragraphs.forEach((b, i) => {
                if (hits.length >= 60 || !('p' in b)) return;
                const m = re.exec(b.p);
                const at = m ? m.index + m[1].length : -1;
                if (at >= 0) hits.push({ i, text: b.p, at });
              });
              if (!hits.length) return <Text style={s.findNote}>No matches for “{findText.trim()}”.</Text>;
              return (
                <>
                  <Text style={s.findNote}>{hits.length >= 60 ? 'First 60 matches' : `${hits.length} match${hits.length === 1 ? '' : 'es'}`}</Text>
                  <ScrollView keyboardShouldPersistTaps="handled">
                    {hits.map((h) => {
                      const from = Math.max(0, h.at - 50);
                      return (
                        <Pressable
                          key={h.i}
                          accessibilityRole="button"
                          onPress={() => {
                            setSearchOpen(false);
                            jumpTo(h.i, last);
                          }}
                          style={s.findRow}>
                          <Text style={s.findSection} numberOfLines={1}>{cleanHeading(sectionOf(book, h.i) || book.title)} · page {pagesOf(book).pageOf[h.i]}</Text>
                          <Text style={s.findText} numberOfLines={3}>
                            {from > 0 ? '…' : ''}
                            {h.text.slice(from, h.at)}
                            <Text style={s.findMatch}>{h.text.slice(h.at, h.at + q.length)}</Text>
                            {h.text.slice(h.at + q.length, h.at + q.length + 120)}…
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </>
              );
            })()}
          </View>
        </KeyboardAvoidingView>
      )}

      {showContents && (
        <>
          <Pressable accessibilityLabel="Close contents" onPress={() => setShowContents(false)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} />
          <View style={[s.sheet, { paddingBottom: 20 + insets.bottom, maxHeight: '75%' }]}>
            <View style={s.handle} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 19 }}>
              <Text style={[s.sheetTitle, { marginTop: 0 }]}>Contents</Text>
              <Text
                accessibilityRole="button"
                style={s.savedLink}
                onPress={() => {
                  setShowContents(false);
                  router.push('/saved');
                }}>
                Saved passages →
              </Text>
            </View>
            <View style={s.contentsHead}>
              <Text style={s.contentsTh}>Section</Text>
              <Text style={s.contentsTh}>Page</Text>
            </View>
            <ScrollView>
              {contentsOf(book).map((c) => (
                <Pressable
                  key={c.paragraph}
                  accessibilityRole="button"
                  onPress={() => {
                    setShowContents(false);
                    jumpTo(c.paragraph, last);
                  }}
                  style={s.contentsRow}>
                  <Text style={[s.contentsTd, current >= c.paragraph && { color: '#fff' }]} numberOfLines={1}>{c.title}</Text>
                  <Text style={s.contentsTd}>{c.page}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </>
      )}

      {showSettings && (
        <>
          <Pressable accessibilityLabel="Close reading settings" onPress={() => setShowSettings(false)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} />
          <View style={[s.sheet, { paddingBottom: 30 + insets.bottom }]}>
            <View style={s.handle} />
            <Text style={s.sheetTitle}>Reading settings</Text>
            <Text style={[s.sheetLabel, { marginTop: 31 }]}>THEME</Text>
            <View style={s.swatches}>
              {(['light', 'dark'] as const).map((t) => {
                const on = prefs.theme === t;
                return (
                  <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t === 'light' ? 'Light' : 'Dark'} onPress={() => setPrefs({ theme: t })} style={{ flex: 1 }}>
                    <View style={[s.swatch, { backgroundColor: t === 'light' ? '#F7F5F0' : '#0E0E0E', borderColor: on ? '#EBEBEB' : '#4A4A4A', borderWidth: on ? 1.5 : 1 }]}>
                      <Text style={[s.swatchAa, { color: t === 'light' ? '#1E1E1E' : '#E5E5E5' }]}>Aa</Text>
                    </View>
                    <Text style={[s.swatchLabel, on && { fontFamily: fonts.semibold, color: '#fff' }]}>{t === 'light' ? 'Light' : 'Dark'}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[s.sheetLabel, { marginTop: 22 }]}>TEXT SIZE</Text>
            <View style={s.sizeRow}>
              <Text style={[s.sizeA, { fontSize: 15.5 }]}>A</Text>
              <View style={s.track}>
                <View style={s.trackLine} />
                <View style={[s.trackFill, { width: `${(TEXT_SIZES.indexOf(size) / (TEXT_SIZES.length - 1)) * 100}%` }]} />
                <View style={s.stops}>
                  {TEXT_SIZES.map((v) => (
                    <Pressable key={v} accessibilityRole="button" accessibilityLabel={`Text size ${v}`} accessibilityState={{ selected: v === size }} onPress={() => setPrefs({ size: v })} style={s.stop}>
                      {v === size ? <View style={s.thumb} /> : <View style={s.dot} />}
                    </Pressable>
                  ))}
                </View>
              </View>
              <Text style={[s.sizeA, { fontSize: 24, color: '#E5E5E5' }]}>A</Text>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

/** "Ask <author>" sheet — Figma "Reader — Ask Marcus" (55:90899). */
function AskSheet({ authorId, bookId, bookTitle, section, paragraph, passage, selected, onClose }: { authorId: string; bookId: string; bookTitle: string; section: string; paragraph: number; passage: string; selected: boolean; onClose: () => void }) {
  const a = byId(authorId)!;
  const insets = useScreenInsets();
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const other = a.id === 'nietzsche' ? 'Marcus Aurelius' : 'Nietzsche';
  const chips = ['What does this mean?', 'Historical context', `How would ${other} respond?`];

  async function send(q: string) {
    if (!q.trim() || busy) return;
    setText('');
    setNotice(null);
    // The first question carries the passage, so the Chats inbox shows what it was about.
    const mine = makeMsg('user', q.trim(), { mode: 'ask', ...(msgs.length === 0 ? { context: { bookId, bookTitle, paragraph, text: passage } } : {}) });
    const next = [...msgs, mine];
    setMsgs(next);
    setBusy(true);
    try {
      const r = await askPhilosopher({ philosopherId: a.id, mode: 'ask', history: next, context: { bookId, paragraph, text: passage } });
      const reply = makeMsg('assistant', r.reply, { sources: r.sources, mode: 'ask' });
      setMsgs([...next, reply]);
      appendToConversation(a.id, [mine, reply]);
    } catch (e) {
      setMsgs(msgs);
      setText(q.trim());
      setNotice(e instanceof LimitReachedError ? 'That’s today’s questions. They’ll be back tomorrow.' : e instanceof BusyError ? `${a.short} is busy — wait a minute, then press send again.` : 'No answer came back. Check your internet connection, then press send again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} />
      <View style={[s.askSheet, { paddingBottom: insets.bottom + 14 }]}>
        <View style={s.handle} />
        <View style={s.askHeader}>
          <Portrait source={a.portrait} size={38} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={s.askTitle}>Ask {a.name}</Text>
              <View style={s.aiTag}><Text style={s.aiTagText}>AI</Text></View>
            </View>
            <Text style={s.askSub}>Your place in {section ? `${section} of ` : ''}{bookTitle} is saved</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={8} style={s.close}>
            <Svg width={10} height={10} viewBox="0 0 10 10"><Path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" /></Svg>
          </Pressable>
        </View>

        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
          <View style={s.selPassage}>
            <Text style={s.selLabel}>{selected ? 'SELECTED PASSAGE' : 'PASSAGE ON SCREEN'}</Text>
            <Text style={s.selText} numberOfLines={4}>{passage}</Text>
          </View>
          {msgs.length === 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {chips.map((c) => (
                <Pressable key={c} accessibilityRole="button" onPress={() => send(c)} style={s.chip}>
                  <Text style={s.chipText}>{c}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {msgs.map((m) =>
            m.role === 'user' ? (
              <View key={m.id} style={{ alignItems: 'flex-end' }}>
                <View style={s.mine}><Text style={s.mineText}>{m.text}</Text></View>
              </View>
            ) : (
              <View key={m.id} style={{ flexDirection: 'row', gap: 8 }}>
                <Portrait source={a.portrait} size={24} />
                <View style={{ flex: 1 }}>
                  <View style={s.theirs}><Text style={s.theirsText}>{m.text}</Text></View>
                  {(m.sources ?? []).slice(0, 2).map((src, i) => (
                    <Text key={i} style={s.askSource}>{src.label} · {KIND_LABEL[src.kind]}</Text>
                  ))}
                </View>
              </View>
            ),
          )}
          {busy && <ActivityIndicator color="#9C9C9C" style={{ alignSelf: 'flex-start', marginLeft: 32 }} />}
          {notice && <Text style={s.askNotice}>{notice}</Text>}
        </ScrollView>

        <View style={s.askInput}>
          <TextInput value={text} onChangeText={setText} placeholder="Ask a follow-up…" placeholderTextColor="rgba(255,255,255,0.3)" style={s.askInputText} onSubmitEditing={() => send(text)} accessibilityLabel={`Ask ${a.short} about this passage`} />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => send(text)} style={s.sendBtn}>
            <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M2 7l10-5-3.5 11-2-4.5z" stroke="#fff" strokeWidth={1.2} fill="none" strokeLinejoin="round" /></Svg>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}


const s = StyleSheet.create({
  veil: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 120 },
  veilText: { fontFamily: fonts.medium, fontSize: 14.5 },
  fill: { flex: 1 },
  retry: { height: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: '#EDEDED', justifyContent: 'center' },
  retryText: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#0E0E0E' },
  h: { fontFamily: fonts.serif, textAlign: 'center', marginTop: 4, marginBottom: 30 },
  p: { fontFamily: fonts.serif, marginBottom: 10 },
  mark: { borderLeftWidth: 2, paddingLeft: 10, marginLeft: -12 },
  savedLink: { fontFamily: fonts.semibold, fontSize: 13, color: colors.gold, padding: 6 },
  contentsHead: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#2A2A2A', marginTop: 10 },
  contentsTh: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff' },
  contentsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 40, gap: 12 },
  contentsTd: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, flexShrink: 1 },
  pageCircle: { marginLeft: 20, marginTop: 10, minWidth: 48, height: 30, paddingHorizontal: 10, borderRadius: 15, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  pageText: { fontFamily: fonts.medium, fontSize: 13.5 },

  toolbar: { alignSelf: 'center', width: 259, backgroundColor: '#232323', borderRadius: 18, borderWidth: 1, borderColor: '#3C3C3C', padding: 13, gap: 10, marginBottom: 14 },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  toolRow2: { flexDirection: 'row', gap: 8 },
  swatchDot: { width: 13, height: 13, borderRadius: 6.5 },
  swatchOn: { borderWidth: 2, borderColor: '#fff' },
  vline: { width: 1, height: 14, backgroundColor: '#4A4A4A', marginHorizontal: 2 },
  aa: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#E5E5E5' },
  selPreview: { fontFamily: fonts.serif, fontSize: 12.5, color: '#BDBDBD' },
  pill: { height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: fonts.semibold, fontSize: 12 },

  explain: { backgroundColor: '#1C1C1C', borderRadius: 16, borderWidth: 1, borderColor: '#313131', padding: 14, marginBottom: 14 },
  explainEyebrow: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: '#9C9C9C' },
  explainText: { fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 22, color: '#EDEDED', marginTop: 8 },
  explainNote: { fontFamily: fonts.italic, fontSize: 12, color: '#8C8C8C', marginTop: 8 },
  explainAction: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#fff' },
  aiTag: { backgroundColor: '#2C2C2C', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  aiTagText: { fontFamily: fonts.semibold, fontSize: 12, color: '#E5E5E5' },

  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: '#EDEDED', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  toastText: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#0E0E0E' },

  bar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 8 },
  toolPill: { flex: 1, height: 60, borderRadius: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 6 },
  toolBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  discuss: { height: 60, borderRadius: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 },
  discussText: { fontFamily: fonts.semibold, fontSize: 17 },

  askSheet: { flexShrink: 1, maxHeight: '92%', backgroundColor: '#1A1A1A', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: '#313131', paddingHorizontal: 18, paddingTop: 10, gap: 12 },
  askHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  askTitle: { fontFamily: fonts.serif, fontSize: 18, color: '#fff' },
  askSub: { fontFamily: fonts.regular, fontSize: 12, color: '#9C9C9C', marginTop: 2 },
  close: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#2A2A2A', alignItems: 'center', justifyContent: 'center' },
  selPassage: { borderLeftWidth: 2, borderLeftColor: colors.gold, paddingLeft: 12, paddingVertical: 4 },
  selLabel: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: '#9C9C9C' },
  selText: { fontFamily: fonts.serif, fontSize: 14.5, lineHeight: 19, color: '#EDEDED', marginTop: 4 },
  chip: { borderWidth: 1, borderColor: '#3C3C3C', borderRadius: 16, paddingHorizontal: 13, paddingVertical: 8 },
  chipText: { fontFamily: fonts.medium, fontSize: 13, color: '#DCDCDC' },
  mine: { maxWidth: '80%', backgroundColor: '#EDEDED', borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 13, paddingVertical: 9 },
  mineText: { fontFamily: fonts.medium, fontSize: 13.5, color: '#0E0E0E' },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#242424', borderRadius: 16, borderTopLeftRadius: 4, paddingHorizontal: 13, paddingVertical: 9 },
  theirsText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, color: '#EDEDED' },
  askSource: { fontFamily: fonts.medium, fontSize: 12, color: colors.gold, marginTop: 6 },
  askNotice: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.textSecondary },
  askInput: { flexDirection: 'row', alignItems: 'center', height: 48, borderRadius: 24, backgroundColor: '#242424', paddingLeft: 16, paddingRight: 6 },
  askInputText: { flex: 1, height: 46, color: '#fff', fontFamily: fonts.medium, fontSize: 14, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  sendBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#1A1A1A', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: '#313131', paddingHorizontal: 23, paddingTop: 10 },
  findInput: { height: 44, borderRadius: 12, backgroundColor: '#262626', paddingHorizontal: 14, marginTop: 14, color: '#fff', fontFamily: fonts.regular, fontSize: 15.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  findNote: { fontFamily: fonts.regular, fontSize: 12.5, color: '#8C8C8C', marginTop: 12, marginBottom: 4 },
  findRow: { paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#2A2A2A' },
  findSection: { fontFamily: fonts.medium, fontSize: 12, color: '#9C9C9C' },
  findText: { fontFamily: fonts.serif, fontSize: 15, lineHeight: 21, color: '#D8D8D8', marginTop: 4 },
  findMatch: { backgroundColor: 'rgba(214,170,90,0.35)', color: '#fff' },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#3C3C3C', alignSelf: 'center' },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 20, color: '#fff', marginTop: 19 },
  sheetLabel: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: '#9C9C9C' },
  swatches: { flexDirection: 'row', gap: 12, marginTop: 13 },
  swatch: { height: 72, borderRadius: 16, justifyContent: 'center', paddingLeft: 16 },
  swatchAa: { fontFamily: fonts.serif, fontSize: 24 },
  swatchLabel: { fontFamily: fonts.regular, fontSize: 14, color: '#C5C5C5', textAlign: 'center', marginTop: 8 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  sizeA: { fontFamily: fonts.serif, color: '#C5C5C5' },
  track: { flex: 1, height: 48, justifyContent: 'center' },
  trackLine: { position: 'absolute', left: 0, right: 0, height: 2, borderRadius: 1, backgroundColor: '#3C3C3C' },
  trackFill: { position: 'absolute', left: 0, height: 2, borderRadius: 1, backgroundColor: '#C5C5C5' },
  stops: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -12 },
  stop: { width: 24, height: 48, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#5A5A5A' },
  thumb: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#EDEDED' },
});
