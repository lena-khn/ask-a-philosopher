// "Symposium summary" layout (Figma 46:65558), also used after "Debate me".
// Generates the neutral summary on first open, then shows it; Share and Save to Notebook.
import * as Clipboard from 'expo-clipboard';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { AITag, ErrorCard, Painting, SummaryBody } from '@/components/dialogue';
import { DarkButton, GradientButton, HeaderBar, SmallIconCircle, type PaintingKey } from '@/components/figma';
import { SkeletonLines } from '@/components/skeleton';
import { DotGrid } from '@/components/ui';
import { byId } from '@/data/philosophers';
import { saveToNotebook, useNotes } from '@/lib/notebook';
import { errorText, ROMAN, type Summary } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

const inFlight = new Set<string>();

export function summaryText(question: string, sides: string[], s: Summary) {
  const name = (id: string) => (id === 'you' ? 'You' : (byId(id)?.name ?? id));
  return [
    question,
    '',
    ...s.positions.map((p) => `${name(p.id)}: ${p.thesis}${p.points.length ? `\n  – ${p.points.join('\n  – ')}` : ''}`),
    '',
    s.agreed && `Where they agreed: ${s.agreed}`,
    s.differed && `Where they differed: ${s.differed}`,
    s.concepts.length ? `Key concepts: ${s.concepts.join(', ')}` : '',
    s.reflection && `For your reflection: ${s.reflection}`,
    '',
    `A neutral AI summary from Ask a Philosopher — ${sides.map(name).join(' and ')}.`,
  ]
    .filter((l) => typeof l === 'string')
    .join('\n');
}

export function SummaryScreen({
  sessionKey,
  title,
  art,
  meta,
  question,
  sides,
  summary,
  generate,
  footer,
}: {
  sessionKey: string;
  title: string;
  art: PaintingKey;
  meta: string;
  question: string;
  sides: string[];
  summary?: Summary;
  generate: () => Promise<unknown>;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);
  // Keep the first generate function: the caller passes a new one each render.
  const [gen] = useState(() => generate);
  const notes = useNotes();
  const saved = notes.some((n) => n.source.key === sessionKey);

  useEffect(() => {
    if (summary || inFlight.has(sessionKey)) return;
    inFlight.add(sessionKey);
    gen()
      .catch((e) => setError(errorText(e, 'summary')))
      .finally(() => inFlight.delete(sessionKey));
  }, [summary, sessionKey, gen, attempt]);

  async function share() {
    if (!summary) return;
    const text = summaryText(question, sides, summary);
    if (Platform.OS === 'web' && !(navigator as { share?: unknown }).share) {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      return;
    }
    Share.share({ message: text }).catch(() => {});
  }

  function save() {
    if (!summary) return;
    saveToNotebook({ kind: 'reflection', title: question, body: summaryText(question, sides, summary), source: { type: title, sides }, sourceKey: sessionKey });
  }

  return (
    <View style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 36 }} showsVerticalScrollIndicator={false}>
        <HeaderBar
          titleStyle={{ marginHorizontal: -24 }}
          title={title}
          right={
            <SmallIconCircle label="Share summary" onPress={share} size={34}>
              <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M6 7.5V1.5M3.6 3.6L6 1.2l2.4 2.4M2 6.5v3.5h8V6.5" stroke="#E6E6E6" strokeWidth={1.1} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
            </SmallIconCircle>
          }
        />
        <View style={{ paddingHorizontal: 22, marginTop: 24 }}>
          <Painting art={art} />
          <View style={s.metaRow}>
            <Text style={s.meta}>{meta}</Text>
            <AITag />
          </View>
          <Text style={s.question}>{question}</Text>
          <Text style={s.lead}>A neutral summary of the debate. No worldview is declared the winner.</Text>

          {summary ? (
            <SummaryBody summary={summary} sides={sides} />
          ) : error ? (
            <ErrorCard
              text={error}
              onRetry={() => {
                setError('');
                setAttempt((n) => n + 1);
              }}
            />
          ) : (
            <View style={{ marginTop: 24, gap: 18 }}>
              <Text style={s.writing}>Writing a neutral summary from the transcript…</Text>
              <SkeletonLines lines={4} />
              <SkeletonLines lines={5} />
            </View>
          )}

          {summary && (
            <View style={s.btnRow}>
              <GradientButton label={saved ? 'Saved to Notebook ✓' : 'Save to Notebook'} onPress={save} />
              <DarkButton label={copied ? 'Copied' : 'Share'} onPress={share} />
            </View>
          )}
          {footer}
        </View>
      </ScrollView>
    </View>
  );
}

export const roundsMeta = (rounds: number, minutes: number) => `${ROMAN[rounds - 1] ?? rounds} ROUND${rounds === 1 ? '' : 'S'} · ${Math.max(1, minutes)} MIN`;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
  meta: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.6, color: '#9A9A9A' },
  question: { fontFamily: fonts.serif, fontSize: 25, lineHeight: 31, color: '#fff', marginTop: 10 },
  lead: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginTop: 8 },
  writing: { fontFamily: fonts.italic, fontSize: 13, color: '#8C8C8C' },
  btnRow: { gap: 12, marginTop: 28 },
});
