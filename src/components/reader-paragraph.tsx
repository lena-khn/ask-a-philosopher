// One paragraph of the reader, selectable the normal way (press and drag).
// Highlights are drawn as a few coloured spans — not one element per word — so long books stay fast.
//   Android/iOS: a read-only TextInput reports the selected range (onSelectionChange).
//   Web: plain selectable text tagged with data-para; the reader reads window.getSelection().
import { memo, useMemo } from 'react';
import { Platform, Text, TextInput, type TextStyle } from 'react-native';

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

export const ReaderParagraph = memo(function ReaderParagraph({
  text,
  index,
  style,
  highlights,
  onNativeSelect,
}: {
  text: string;
  index: number;
  style: TextStyle;
  highlights: Highlight[];
  onNativeSelect: (paragraph: number, start: number, end: number) => void;
}) {
  const spans = useMemo(() => spansFor(text, highlights), [text, highlights]);
  const children = spans.map((sp, k) =>
    sp.color ? (
      <Text key={k} style={{ backgroundColor: sp.color + '59' }}>
        {sp.text}
      </Text>
    ) : (
      sp.text
    ),
  );

  if (Platform.OS === 'web') {
    return (
      // `dataSet` becomes data-para="…" on web so the reader can find which paragraph was selected.
      <Text selectable style={style} {...({ dataSet: { para: String(index) } } as object)}>
        {children}
      </Text>
    );
  }

  // Every piece of text carries the reader's colour and font, so light mode works on phones too.
  const inner: TextStyle = { color: style.color, fontFamily: style.fontFamily, fontSize: style.fontSize, lineHeight: style.lineHeight };
  return (
    <TextInput
      multiline
      editable
      showSoftInputOnFocus={false}
      caretHidden
      autoCorrect={false}
      spellCheck={false}
      scrollEnabled={false}
      contextMenuHidden
      underlineColorAndroid="transparent"
      selectionColor="rgba(78,118,186,0.45)"
      onChangeText={() => {}}
      onSelectionChange={(e) => onNativeSelect(index, e.nativeEvent.selection.start, e.nativeEvent.selection.end)}
      style={[style, { padding: 0, paddingTop: 0, paddingBottom: 0, textAlignVertical: 'top' }]}>
      {spans.map((sp, k) => (
        <Text key={k} style={[inner, sp.color ? { backgroundColor: sp.color + '59' } : null]}>
          {sp.text}
        </Text>
      ))}
    </TextInput>
  );
});
