// Shared pieces for Mentor, Debate me and the Symposium (Figma "Socratic Mentor Mode",
// "Private conversations" and "The Symposium" frames).
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { GreekKey, PAINTINGS, type PaintingKey } from '@/components/figma';
import { Portrait } from '@/components/ui';
import { BOOKS } from '@/data/books';
import { byId, SCHOOL } from '@/data/philosophers';
import { KIND_LABEL, type Source } from '@/lib/chat';
import { useProfile } from '@/lib/profile';
import { ROMAN, type Summary } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

export const CAPTIONS: Partial<Record<PaintingKey, string>> = {
  athens: 'Raphael, The School of Athens, 1509–11',
  death: 'David, The Death of Socrates, 1787',
  aristotle: 'Rembrandt, Aristotle with a Bust of Homer, 1653',
  homer: 'Ingres, The Apotheosis of Homer, 1827',
  parnassus: 'Raphael, The Parnassus, 1511',
};

/** Speaker accent colours (Figma: Nietzsche violet on the left, Marcus teal on the right, a third in gold). */
export const SIDE_COLORS = ['#7F73D6', '#4B999D', '#C9A15A'];

export function Painting({ art, height = 170, caption = true, children }: { art: PaintingKey; height?: number; caption?: boolean; children?: ReactNode }) {
  return (
    <View>
      <View style={[st.painting, { height }]}>
        <Image source={PAINTINGS[art]} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
        {children}
      </View>
      {caption && CAPTIONS[art] && <Text style={st.caption}>{CAPTIONS[art]}</Text>}
    </View>
  );
}

export function AITag() {
  return (
    <View style={st.ai}>
      <Text style={st.aiText}>AI</Text>
    </View>
  );
}

export function Eyebrow({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[st.eyebrow, style]}>{children}</Text>;
}

export function BookIcon({ color = '#9A9A9A' }: { color?: string }) {
  return (
    <Svg width={11} height={10} viewBox="0 0 12 10">
      <Path d="M1 1.5h3.2A1.8 1.8 0 016 3.3V9a1.4 1.4 0 00-1.4-1.4H1zM11 1.5H7.8A1.8 1.8 0 006 3.3V9a1.4 1.4 0 011.4-1.4H11z" stroke={color} strokeWidth={0.9} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

/** "📖 The Antichrist §2 · AI interpretation" — taps open the passage in the Library when we have it. */
export function SourceLine({ source, style }: { source?: Source; style?: object }) {
  if (!source) return null;
  const open = source.bookId ? () => router.push({ pathname: '/reader/[id]', params: { id: source.bookId!, at: String(source.paragraph ?? 0), mark: String(source.paragraph ?? 0) } }) : undefined;
  return (
    <Pressable accessibilityRole={open ? 'link' : undefined} disabled={!open} onPress={open} style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }, style]}>
      <BookIcon />
      <Text style={st.sourceText} numberOfLines={2}>
        {source.label} · {KIND_LABEL[source.kind]}
      </Text>
    </Pressable>
  );
}

/** Bottom sheet with backdrop and handle (same look as the reader's sheets). */
export function Sheet({ onClose, children, style, scroll = true }: { onClose: () => void; children: ReactNode; style?: ViewStyle; scroll?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.62)' }]} />
      <View style={[st.sheet, { paddingBottom: 22 + insets.bottom }, style]}>
        <View style={st.handle} />
        {scroll ? (
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
            {children}
          </ScrollView>
        ) : (
          children
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Roman-numbered row: "I   Title / body". */
export function RomanRow({ n, title, body, last, muted, right }: { n: number; title: string; body?: string; last?: boolean; muted?: boolean; right?: ReactNode }) {
  return (
    <View style={[st.romanRow, !last && st.divider]}>
      <Text style={[st.roman, muted && { opacity: 0.5 }]}>{ROMAN[n] ?? n + 1}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[st.romanTitle, muted && { color: '#8A8A8A' }]}>{title}</Text>
        {!!body && <Text style={st.romanBody}>{body}</Text>}
      </View>
      {right}
    </View>
  );
}

export function Quote({ eyebrow, text, color = '#5A5A5A', style }: { eyebrow?: string; text: string; color?: string; style?: object }) {
  return (
    <View style={[{ borderLeftWidth: 2, borderLeftColor: color, paddingLeft: 14 }, style]}>
      {!!eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <Text style={st.quote}>{text}</Text>
    </View>
  );
}

export function Pill({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} hitSlop={6} style={[st.pill, selected && st.pillOn]}>
      <Text style={[st.pillText, selected && { color: '#0E0E0E' }]}>{label}</Text>
    </Pressable>
  );
}

/** Small italic "Nietzsche is preparing a rebuttal…" line with the speaker's portrait. */
export function Preparing({ id, text }: { id?: string; text: string }) {
  const p = id ? byId(id) : undefined;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {p && <Portrait source={p.portrait} size={18} />}
      <Text style={st.preparing}>{text}</Text>
    </View>
  );
}

export function ErrorCard({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <View style={st.error}>
      <Text style={st.errorText}>{text}</Text>
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8} style={st.retry}>
          <Text style={st.retryText}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}

export function LockIcon({ color = '#9A9A9A' }: { color?: string }) {
  return (
    <Svg width={8} height={9} viewBox="0 0 9 10">
      <Rect x={1} y={4.3} width={7} height={5} rx={1.2} fill={color} />
      <Path d="M2.6 4.3V3a1.9 1.9 0 013.8 0v1.3" stroke={color} strokeWidth={1} fill="none" />
    </Svg>
  );
}

export function SendIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18">
      <Path d="M16 2L8 10M16 2l-5 14-3-6-6-3 14-5z" fill="#fff" stroke="#fff" strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
}

export function PlusIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16">
      <Path d="M8 2v12M2 8h12" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

export function Stack({ ids, size = 24 }: { ids: string[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {ids.map((id, i) => {
        const p = byId(id);
        return p ? (
          <View key={id} style={{ marginLeft: i ? -size * 0.32 : 0, borderRadius: size / 2, borderWidth: 1.5, borderColor: colors.background }}>
            <Portrait source={p.portrait} size={size} />
          </View>
        ) : null;
      })}
    </View>
  );
}

export const vsNames = (ids: string[]) => (ids.length > 2 ? ids.map((m) => byId(m)?.short).join(' vs. ') : ids.map((m) => byId(m)?.name).join(' vs. '));

const nameOf = (id: string) => (id === 'you' ? 'You' : (byId(id)?.name ?? id));
const shortOf = (id: string) => (id === 'you' ? 'You' : (byId(id)?.short ?? id));

/**
 * The neutral summary body — Figma "Symposium — Summary": positions, where they agreed / differed,
 * key concepts, strengths and weak points, read further, a question for reflection.
 */
export function SummaryBody({ summary, sides }: { summary: Summary; sides: string[] }) {
  const profile = useProfile();
  return (
    <View>
      {summary.positions.map((pos) => {
        const i = Math.max(0, sides.indexOf(pos.id));
        const p = pos.id === 'you' ? undefined : byId(pos.id);
        return (
          <View key={pos.id} style={[st.position, { borderLeftColor: SIDE_COLORS[i % SIDE_COLORS.length] }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {p ? <Portrait source={p.portrait} size={30} /> : <Avatar url={profile.avatarUrl} name={profile.name || 'You'} size={30} />}
              <View>
                <Text style={st.posName}>{nameOf(pos.id)}</Text>
                {p && <Text style={st.posSchool}>{SCHOOL[p.id]}</Text>}
              </View>
            </View>
            <Text style={st.thesis}>{pos.thesis}</Text>
            {pos.points.map((pt) => (
              <Text key={pt} style={st.point}>•  {pt}</Text>
            ))}
          </View>
        );
      })}

      <View style={{ marginTop: 22, marginBottom: 6 }}>
        <GreekKey width={358} color="#4A4A4A" />
      </View>
      {!!summary.agreed && <RomanRow n={0} title="Where they agreed" body={summary.agreed} />}
      {!!summary.differed && <RomanRow n={1} title="Where they differed" body={summary.differed} last />}

      {summary.concepts.length > 0 && (
        <>
          <Text style={st.h2}>Key concepts</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {summary.concepts.map((c) => (
              <View key={c} style={st.concept}><Text style={st.conceptText}>{c}</Text></View>
            ))}
          </View>
        </>
      )}

      {summary.strengths.length > 0 && (
        <>
          <Text style={st.h2}>Strengths and weak points</Text>
          <Text style={st.sub}>How the arguments held up — not who was right.</Text>
          <View style={{ marginTop: 8 }}>
            {summary.strengths.map((x, i) => (
              <View key={`${x.id}${x.kind}${i}`} style={[st.strRow, i < summary.strengths.length - 1 && st.divider]}>
                <Text style={st.strName}>{shortOf(x.id)}</Text>
                <Text style={st.strKind}>{x.kind === 'weak' ? 'Weak point' : 'Strength'}</Text>
                <Text style={st.strText}>{x.text}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      {summary.readFurther.length > 0 && (
        <>
          <Text style={st.h2}>Read further</Text>
          {summary.readFurther.map((r, i) => {
            const b = BOOKS.find((x) => x.id === r.bookId);
            if (!b) return null;
            return (
              <Pressable
                key={r.bookId}
                accessibilityRole="button"
                accessibilityLabel={`Open ${b.title}`}
                onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.id } })}
                style={[st.readRow, i < summary.readFurther.length - 1 && st.divider]}>
                <BookIcon color="#CFCFCF" />
                <View style={{ flex: 1 }}>
                  <Text style={st.readTitle} numberOfLines={1}>{b.title}</Text>
                  <Text style={st.readDetail} numberOfLines={1}>{r.detail || byId(b.author)?.name}</Text>
                </View>
                <Text style={st.open}>Open</Text>
              </Pressable>
            );
          })}
        </>
      )}

      {!!summary.reflection && <Quote eyebrow="FOR YOUR REFLECTION" text={summary.reflection} style={{ marginTop: 22 }} />}
    </View>
  );
}

export const st = StyleSheet.create({
  painting: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#1A1A1A' },
  caption: { fontFamily: fonts.italic, fontSize: 12, color: '#7C7C7C', marginTop: 8 },
  ai: { backgroundColor: '#2C2C2C', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, borderWidth: 0.5, borderColor: '#4A4A4A' },
  aiText: { fontFamily: fonts.semibold, fontSize: 12, color: '#D8D8D8', letterSpacing: 0.3 },
  eyebrow: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.6, color: '#9A9A9A', textTransform: 'uppercase' },
  sourceText: { flexShrink: 1, fontFamily: fonts.italic, fontSize: 12, color: '#8E8E8E' },
  // In the normal flow (not absolute), so the keyboard padding pushes it up.
  sheet: { maxHeight: '92%', flexShrink: 1, backgroundColor: '#1A1A1A', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: '#2C2C2C', paddingHorizontal: 20, paddingTop: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#3C3C3C', alignSelf: 'center', marginBottom: 14 },
  romanRow: { flexDirection: 'row', gap: 16, paddingVertical: 13, alignItems: 'flex-start' },
  divider: { borderBottomWidth: 1, borderBottomColor: '#2A2A2A' },
  roman: { width: 26, fontFamily: fonts.serif, fontSize: 14.5, color: '#7C7C7C', marginTop: 1 },
  romanTitle: { fontFamily: fonts.semibold, fontSize: 14.5, color: '#fff' },
  romanBody: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, marginTop: 4 },
  quote: { fontFamily: fonts.serif, fontSize: 17.5, lineHeight: 25, color: '#EDEDED', marginTop: 6 },
  pill: { height: 34, paddingHorizontal: 16, borderRadius: 17, borderWidth: 1, borderColor: '#3A3A3A', backgroundColor: '#141414', alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: '#EBEBEB', borderColor: '#EBEBEB' },
  pillText: { fontFamily: fonts.regular, fontSize: 14.5, color: '#fff' },
  preparing: { fontFamily: fonts.italic, fontSize: 12.5, color: '#8C8C8C' },
  error: { borderWidth: 1, borderColor: 'rgba(201,93,85,0.45)', backgroundColor: 'rgba(201,93,85,0.06)', borderRadius: 14, padding: 12, gap: 8 },
  errorText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 19, color: colors.textSecondary },
  retry: { alignSelf: 'flex-start', height: 30, paddingHorizontal: 14, borderRadius: 15, backgroundColor: '#EDEDED', justifyContent: 'center' },
  retryText: { fontFamily: fonts.semibold, fontSize: 13, color: '#0E0E0E' },
  position: { borderLeftWidth: 2, paddingLeft: 16, paddingVertical: 4, marginTop: 18 },
  posName: { fontFamily: fonts.semibold, fontSize: 14, color: '#fff' },
  posSchool: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A' },
  thesis: { fontFamily: fonts.serif, fontSize: 18, lineHeight: 26, color: '#fff', marginTop: 12, marginBottom: 6 },
  point: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.textSecondary, marginTop: 4 },
  h2: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff', marginTop: 28, marginBottom: 10 },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A', marginTop: -6 },
  concept: { height: 34, paddingHorizontal: 16, borderRadius: 17, borderWidth: 1, borderColor: '#3A3A3A', justifyContent: 'center' },
  conceptText: { fontFamily: fonts.regular, fontSize: 14.5, color: '#fff' },
  strRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 8 },
  strName: { width: 112, fontFamily: fonts.semibold, fontSize: 13, color: '#fff' },
  strKind: { width: 70, fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A' },
  strText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: '#E0E0E0' },
  readRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  readTitle: { fontFamily: fonts.serif, fontSize: 16, color: '#fff' },
  readDetail: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A', marginTop: 2 },
  open: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
});
