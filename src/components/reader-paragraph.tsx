// One paragraph of the reader. Highlights are drawn as a few coloured spans — not one element per
// word — so long books stay fast.
//
// Selecting text:
//   Phones and tablets (and touch screens on the web): press and hold a word to select it. Two handles
//   appear at the ends of the selection; drag them to select more or less. While a handle moves, a
//   magnifier above the finger shows the words under it, larger. Only the paragraph being selected is
//   laid out word by word (so each word's position is known); every other paragraph is plain text.
//   Computers (mouse): the browser's own selection, read by the reader through data-para.
import { memo, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, Text, View, type GestureResponderEvent, type TextStyle } from 'react-native';

import type { Highlight } from '@/lib/highlights';

type Span = { text: string; color?: string };

function spansFor(text: string, highlights: Highlight[]): Span[] {
  if (!highlights.length) return [{ text }];
  const sorted = [...highlights].sort((a, b) => a.start - b.start);
  const out: Span[] = [];
  let pos = 0;
  for (const h of sorted) {
    const s = Math.max(pos, Math.min(h.start, text.length));
    const e = Math.max(s, Math.min(h.end, text.length));
    if (s > pos) out.push({ text: text.slice(pos, s) });
    if (e > s) out.push({ text: text.slice(s, e), color: h.color });
    pos = Math.max(pos, e);
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}

/** Expand a raw selection to whole words and trim spaces. */
export function snapToWords(text: string, start: number, end: number) {
  let s = Math.max(0, Math.min(start, end));
  let e = Math.min(text.length, Math.max(start, end));
  while (s > 0 && /\S/.test(text[s - 1])) s--;
  while (e < text.length && /\S/.test(text[e])) e++;
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return { start: s, end: e };
}

/** True where selection works by touch (our own handles) rather than with a mouse. */
export const TOUCH_SELECT =
  Platform.OS !== 'web' ||
  (typeof window !== 'undefined' && typeof navigator !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));

type Token = { word: string; space: string; start: number; end: number };
type Frame = { x: number; y: number; w: number; h: number };

function tokenize(text: string): Token[] {
  const out: Token[] = [];
  const re = /(\S+)(\s*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ word: m[1], space: m[2], start: m.index, end: m.index + m[1].length });
  return out;
}

/** Word indices covered by a character range. */
function wordRange(tokens: Token[], start: number, end: number): [number, number] {
  let a = tokens.findIndex((t) => t.end > start);
  if (a < 0) a = tokens.length - 1;
  let b = a;
  while (b + 1 < tokens.length && tokens[b + 1].start < end) b++;
  return [a, b];
}

/** The word nearest to a point inside the paragraph. */
function wordAt(frames: (Frame | undefined)[], x: number, y: number): number {
  const known: { f: Frame; i: number }[] = [];
  frames.forEach((f, i) => f && known.push({ f, i }));
  if (!known.length) return 0;
  const lines = [...new Set(known.map((v) => v.f.y))].sort((p, q) => p - q);
  let lineY = lines[0];
  for (const ly of lines) if (y >= ly) lineY = ly;
  let best = known[0];
  let bestD = Infinity;
  for (const v of known) {
    if (v.f.y !== lineY) continue;
    const d = x < v.f.x ? v.f.x - x : x > v.f.x + v.f.w ? x - (v.f.x + v.f.w) : 0;
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best.i;
}

const countKnown = (frames: (Frame | undefined)[]) => frames.filter(Boolean).length;

const SELECT_BG = 'rgba(78,118,186,0.45)';
const HANDLE = '#4E76BA';
const LOUPE_W = 150;
const LOUPE_H = 56;
const ZOOM = 1.45;

export const ReaderParagraph = memo(function ReaderParagraph({
  text,
  index,
  style,
  highlights,
  selStart = -1,
  selEnd = -1,
  loupeBg = '#1C1C1C',
  onNativeSelect,
  onDragging,
}: {
  text: string;
  index: number;
  style: TextStyle;
  highlights: Highlight[];
  /** The selection inside this paragraph (character offsets), or -1 when there is none. */
  selStart?: number;
  selEnd?: number;
  /** Background of the magnifier (the reader's page colour). */
  loupeBg?: string;
  onNativeSelect: (paragraph: number, start: number, end: number) => void;
  /** Called with true while a handle is being dragged, so the page doesn't scroll. */
  onDragging?: (on: boolean) => void;
}) {
  const spans = useMemo(() => spansFor(text, highlights), [text, highlights]);

  if (!TOUCH_SELECT) {
    const children = spans.map((sp, k) =>
      sp.color ? (
        <Text key={k} style={{ backgroundColor: sp.color + '59' }}>
          {sp.text}
        </Text>
      ) : (
        sp.text
      ),
    );
    return (
      // `dataSet` becomes data-para="…" on web so the reader can find which paragraph was selected.
      <Text selectable style={style} {...({ dataSet: { para: String(index) } } as object)}>
        {children}
      </Text>
    );
  }

  return (
    <TouchParagraph
      text={text}
      index={index}
      style={style}
      spans={spans}
      highlights={highlights}
      selStart={selStart}
      selEnd={selEnd}
      loupeBg={loupeBg}
      onSelect={onNativeSelect}
      onDragging={onDragging}
    />
  );
});

function TouchParagraph({
  text,
  index,
  style,
  spans,
  highlights,
  selStart,
  selEnd,
  loupeBg,
  onSelect,
  onDragging,
}: {
  text: string;
  index: number;
  style: TextStyle;
  spans: Span[];
  highlights: Highlight[];
  selStart: number;
  selEnd: number;
  loupeBg: string;
  onSelect: (paragraph: number, start: number, end: number) => void;
  onDragging?: (on: boolean) => void;
}) {
  const tokens = useMemo(() => tokenize(text), [text]);
  const box = useRef<ComponentRef<typeof View>>(null);
  const frames = useRef<(Frame | undefined)[]>([]);
  const flush = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPoint = useRef<{ x: number; y: number } | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const dragRef = useRef<{ a: number; b: number } | null>(null);
  const [measuring, setMeasuring] = useState(false); // a long press is waiting for word positions
  // Phones: the lines exactly as the plain text broke them, so the words don't move when selecting starts.
  const [lines, setLines] = useState<string[] | null>(null);
  const rowY = useRef<(number | undefined)[]>([]);
  // Every word's position, for the text size and width it was measured at.
  const [layout, setLayout] = useState<{ key: string; frames: Frame[] } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState<{ a: number; b: number; x: number; y: number } | null>(null);
  const hasSel = selStart >= 0 && selEnd > selStart;
  const wordMode = hasSel || measuring || !!drag;
  const fontSize = style.fontSize ?? 17;
  const lineH = style.lineHeight ?? Math.round(fontSize * 1.3);
  const key = `${fontSize}|${lineH}|${Math.round(size.w)}`;
  const rows = useMemo(() => rowStarts(tokens, text, lines), [tokens, text, lines]);
  const known = layout && layout.key === key && layout.frames.length === tokens.length ? layout.frames : null;
  const [a, b] = drag ? [drag.a, drag.b] : hasSel ? wordRange(tokens, selStart, selEnd) : [-1, -1];

  // Values the delayed layout callback needs.
  const latest = useRef({ key, tokens, index, onSelect, rows });
  useEffect(() => {
    latest.current = { key, tokens, index, onSelect, rows };
  });
  useEffect(
    () => () => {
      if (flush.current) clearTimeout(flush.current);
    },
    [],
  );

  const selectWordAt = (fr: Frame[], x: number, y: number) => {
    const t = tokens[wordAt(fr, x, y)];
    if (t) onSelect(index, t.start, t.end);
  };

  const onLongPress = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;
    box.current?.measureInWindow((x, y) => {
      const point = { x: pageX - x, y: pageY - y };
      if (known) return selectWordAt(known, point.x, point.y);
      // Lay the paragraph out word by word first; the word is picked once positions are known.
      frames.current = [];
      rowY.current = [];
      pendingPoint.current = point;
      setMeasuring(true);
    });
  };

  const onWordLayout = (i: number, f: Frame) => {
    frames.current[i] = f;
    flushWhenComplete();
  };
  const onRowLayout = (r: number, y: number) => {
    rowY.current[r] = y;
    flushWhenComplete();
  };
  // One update for the whole paragraph, once every word (and line) has reported where it is.
  const flushWhenComplete = () => {
    if (countKnown(frames.current) !== tokens.length || flush.current) return;
    if (rows && rowY.current.filter((v) => v != null).length !== rows.length) return;
    flush.current = setTimeout(() => {
      flush.current = null;
      const L = latest.current;
      // Inside a line, a word's position is relative to its line: add the line's own offset.
      const rowOf = L.rows ? rowIndex(L.rows, L.tokens.length) : null;
      const fr = (frames.current as Frame[]).map((f, i) => (rowOf ? { ...f, y: f.y + (rowY.current[rowOf[i]] ?? 0) } : f));
      setLayout({ key: L.key, frames: fr });
      const p = pendingPoint.current;
      if (!p) return;
      pendingPoint.current = null;
      setMeasuring(false);
      const t = L.tokens[wordAt(fr, p.x, p.y)];
      if (t) L.onSelect(L.index, t.start, t.end);
    }, 0);
  };

  // Dragging a handle: the finger is on the handle, under the line, so aim at the line just above it.
  const grant = (which: 'start' | 'end') => {
    dragRef.current = { a, b };
    onDragging?.(true);
    box.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
    });
    const f = known?.[which === 'start' ? a : b];
    setDrag({ a, b, x: f ? (which === 'start' ? f.x : f.x + f.w) : 0, y: f ? f.y + f.h / 2 : 0 });
  };
  const move = (which: 'start' | 'end', e: GestureResponderEvent) => {
    const cur = dragRef.current;
    if (!cur || !known) return;
    const x = e.nativeEvent.pageX - origin.current.x;
    const y = e.nativeEvent.pageY - origin.current.y - lineH * 0.9;
    const w = wordAt(known, x, y);
    const next = which === 'start' ? { a: Math.min(w, cur.b), b: cur.b } : { a: cur.a, b: Math.max(w, cur.a) };
    dragRef.current = next;
    setDrag({ ...next, x, y: known[w].y + known[w].h / 2 });
  };
  const finishDrag = () => {
    const cur = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    onDragging?.(false);
    if (cur && tokens[cur.a] && tokens[cur.b]) onSelect(index, tokens[cur.a].start, tokens[cur.b].end);
  };

  const textStyle: TextStyle = { ...style, marginBottom: 0 };

  const fa = known && a >= 0 ? known[a] : undefined;
  const fb = known && b >= 0 ? known[b] : undefined;
  const endX = fb ? fb.x + fb.w - (tokens[b]?.space ? fontSize * 0.27 : 0) : 0;

  // Magnifier: the same words, larger, centred on the finger.
  let loupe = null;
  if (drag && known && size.w) {
    const left = Math.max(-8, Math.min(size.w - LOUPE_W + 8, drag.x - LOUPE_W / 2));
    const top = drag.y - lineH * 0.6 - LOUPE_H - 14;
    const tx = drag.x - left;
    const ty = LOUPE_H / 2;
    loupe = (
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left, top, width: LOUPE_W, height: LOUPE_H, borderRadius: LOUPE_H / 2, overflow: 'hidden', backgroundColor: loupeBg, borderWidth: 1, borderColor: 'rgba(150,150,150,0.45)', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 8, zIndex: 20 }}>
        <View style={{ position: 'absolute', width: size.w, height: size.h, left: tx - (size.w / 2 + (drag.x - size.w / 2) * ZOOM), top: ty - (size.h / 2 + (drag.y - size.h / 2) * ZOOM), transform: [{ scale: ZOOM }] }}>
          <Words tokens={tokens} rows={rows} a={a} b={b} highlights={highlights} textStyle={textStyle} />
        </View>
      </View>
    );
  }

  return (
    <View
      ref={box}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      // Room under the last line for the handles, so they can be grabbed.
      style={{ marginBottom: style.marginBottom ?? 10, paddingBottom: hasSel ? 20 : 0, zIndex: drag ? 10 : 0 }}>
      <Pressable
        onLongPress={onLongPress}
        delayLongPress={350}
        // A tap on the selected paragraph closes the selection.
        onPress={hasSel ? () => onSelect(index, 0, 0) : undefined}
        accessibilityHint="Press and hold a word to select it"
        {...({ dataSet: { para: String(index) } } as object)}
        style={Platform.OS === 'web' ? ({ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } as object) : undefined}>
        {wordMode ? (
          <Words tokens={tokens} rows={rows} a={a} b={b} highlights={highlights} textStyle={textStyle} onWordLayout={onWordLayout} onRowLayout={onRowLayout} />
        ) : (
          <Text style={textStyle} onTextLayout={Platform.OS === 'web' ? undefined : (e) => setLines(e.nativeEvent.lines.map((l) => l.text))}>
            {spans.map((sp, k) =>
              sp.color ? (
                <Text key={k} style={{ backgroundColor: sp.color + '59' }}>
                  {sp.text}
                </Text>
              ) : (
                sp.text
              ),
            )}
          </Text>
        )}
      </Pressable>

      {/* The two handles: drag them to select more or less. */}
      {fa && (
        <View
          onStartShouldSetResponder={() => true}
          onStartShouldSetResponderCapture={() => true}
          onMoveShouldSetResponderCapture={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={() => grant('start')}
          onResponderMove={(e) => move('start', e)}
          onResponderRelease={() => finishDrag()}
          onResponderTerminate={() => finishDrag()}
          hitSlop={14}
          accessibilityLabel="Selection start"
          style={{ position: 'absolute', left: fa.x - 14, top: fa.y, width: 28, height: fa.h + 20, alignItems: 'center' }}>
          <View style={{ width: 2.5, height: fa.h, backgroundColor: HANDLE, borderRadius: 1 }} />
          <View style={{ width: 16, height: 16, borderRadius: 8, borderTopRightRadius: 0, backgroundColor: HANDLE, marginLeft: -14 }} />
        </View>
      )}
      {fb && (
        <View
          onStartShouldSetResponder={() => true}
          onStartShouldSetResponderCapture={() => true}
          onMoveShouldSetResponderCapture={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={() => grant('end')}
          onResponderMove={(e) => move('end', e)}
          onResponderRelease={() => finishDrag()}
          onResponderTerminate={() => finishDrag()}
          hitSlop={14}
          accessibilityLabel="Selection end"
          style={{ position: 'absolute', left: endX - 14, top: fb.y, width: 28, height: fb.h + 20, alignItems: 'center' }}>
          <View style={{ width: 2.5, height: fb.h, backgroundColor: HANDLE, borderRadius: 1 }} />
          <View style={{ width: 16, height: 16, borderRadius: 8, borderTopLeftRadius: 0, backgroundColor: HANDLE, marginLeft: 14 }} />
        </View>
      )}
      {loupe}
    </View>
  );
}

/** Where each line starts (word index), from the lines the plain text was broken into; null if unknown. */
function rowStarts(tokens: Token[], text: string, lines: string[] | null): number[] | null {
  if (!lines?.length || lines.join('').length !== text.length) return null;
  const ends: number[] = [];
  let pos = 0;
  for (const l of lines) ends.push((pos += l.length));
  const starts: number[] = [];
  let k = -1;
  tokens.forEach((t, i) => {
    let line = 0;
    while (line < ends.length - 1 && t.start >= ends[line]) line++;
    if (line !== k) {
      starts.push(i);
      k = line;
    }
  });
  return starts.length ? starts : null;
}

/** The line number of every word. */
function rowIndex(rows: number[], count: number): number[] {
  const out: number[] = [];
  for (let r = 0; r < rows.length; r++) for (let i = rows[r]; i < (rows[r + 1] ?? count); i++) out[i] = r;
  return out;
}

/**
 * The paragraph one word at a time (so each word's position is known), with the selection shown.
 * With `rows` (phones), the words keep the plain text's own line breaks; otherwise they wrap.
 */
function Words({
  tokens,
  rows,
  a,
  b,
  highlights,
  textStyle,
  onWordLayout,
  onRowLayout,
}: {
  tokens: Token[];
  rows: number[] | null;
  a: number;
  b: number;
  highlights: Highlight[];
  textStyle: TextStyle;
  onWordLayout?: (i: number, f: Frame) => void;
  onRowLayout?: (r: number, y: number) => void;
}) {
  const word = (t: Token, i: number, lineEnd: boolean) => {
    const on = i >= a && i <= b;
    const hl = highlights.find((h) => h.start < t.end && h.end > t.start)?.color;
    const bg = on ? SELECT_BG : hl ? hl + '59' : undefined;
    const spaceOn = on && i + 1 <= b;
    return (
      <Text
        key={i}
        style={textStyle}
        onLayout={
          onWordLayout
            ? (e) => {
                const { x, y, width, height } = e.nativeEvent.layout;
                onWordLayout(i, { x, y, w: width, h: height });
              }
            : undefined
        }>
        <Text style={bg ? { backgroundColor: bg } : undefined}>{t.word}</Text>
        {!!t.space && !lineEnd && <Text style={spaceOn ? { backgroundColor: SELECT_BG } : undefined}> </Text>}
      </Text>
    );
  };
  if (rows) {
    return (
      <View>
        {rows.map((s, r) => {
          const e = rows[r + 1] ?? tokens.length;
          return (
            <View key={r} style={{ flexDirection: 'row' }} onLayout={onRowLayout ? (ev) => onRowLayout(r, ev.nativeEvent.layout.y) : undefined}>
              {tokens.slice(s, e).map((t, k) => word(t, s + k, s + k === e - 1))}
            </View>
          );
        })}
      </View>
    );
  }
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{tokens.map((t, i) => word(t, i, false))}</View>;
}
