// Mentor — Reflection: matches Figma "Mentor — Reflection" (43:52780).
// Where you began, where you arrived (in your own words), the assumptions you examined,
// a tension you noticed, another philosopher's perspective and questions to keep asking.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AITag, ErrorCard, Eyebrow, LockIcon, Painting, Quote } from '@/components/dialogue';
import { DarkButton, GradientButton, GreekKey, HeaderBar } from '@/components/figma';
import { SkeletonLines } from '@/components/skeleton';
import { DotGrid, Portrait } from '@/components/ui';
import { byId } from '@/data/philosophers';
import { saveToNotebook, useNotes } from '@/lib/notebook';
import { errorText, mentorReflect, ROMAN, saveSession, useSession, type MentorSession, type Reflection } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

const inFlight = new Set<string>();
const STATUS: Record<Reflection['assumptions'][number]['status'], string> = { questioned: 'Questioned', kept: 'Kept', new: 'New' };

function reflectionText(s: MentorSession, r: Reflection) {
  const p = byId(s.philosopherId);
  return [
    `With ${p?.name}: what I discovered`,
    `Where I began: “${s.belief}”`,
    `Where I arrived: “${r.arrived}”`,
    r.assumptions.length ? `Assumptions: ${r.assumptions.map((a) => `${a.text} (${STATUS[a.status].toLowerCase()})`).join('; ')}` : '',
    r.tension && `A tension I noticed: ${r.tension}`,
    r.perspective && `Another perspective — ${byId(r.perspective.philosopherId)?.name}: ${r.perspective.text} (${r.perspective.label}, AI interpretation)`,
    r.questions.length ? `Questions to keep asking:\n- ${r.questions.join('\n- ')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export default function MentorReflection() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useSession<MentorSession>('mentor', id);
  const insets = useSafeAreaInsets();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const notes = useNotes();

  useEffect(() => {
    if (!s || s.reflection || inFlight.has(s.id)) return;
    inFlight.add(s.id);
    mentorReflect(s)
      .catch((e) => setError(errorText(e, 'reflection')))
      .finally(() => inFlight.delete(s.id));
  }, [s, attempt]);

  if (!s) return <View style={st.screen} />;
  const p = byId(s.philosopherId)!;
  const r = s.reflection;
  const answered = s.steps.filter((x) => x.answer).length;
  const minutes = Math.max(1, Math.round((s.updatedAt - s.createdAt) / 60000));
  const saved = notes.some((n) => n.source.key === `mentor:${s.id}`);
  const other = r?.perspective ? byId(r.perspective.philosopherId) : undefined;

  async function continueDialogue() {
    await saveSession({ ...s!, done: false });
    router.replace({ pathname: '/mentor/[id]', params: { id: s!.id } });
  }

  return (
    <View style={st.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 36 }} showsVerticalScrollIndicator={false}>
        <HeaderBar title="Reflection" />
        <View style={{ paddingHorizontal: 22, marginTop: 24 }}>
          <Painting art="aristotle" />
          <Text style={st.meta}>
            WITH {p.short.toUpperCase()} · {answered} QUESTION{answered === 1 ? '' : 'S'} · {minutes} MIN
          </Text>
          <Text style={st.title}>What you discovered</Text>

          <View style={[st.stageRow, { marginTop: 10, paddingBottom: 14 }, st.divider]}>
            <Text style={[st.roman, { color: '#7C7C7C' }]}>I</Text>
            <View style={{ flex: 1 }}>
              <Eyebrow>Where you began</Eyebrow>
              <Text style={st.stageQuote}>“{s.belief}”</Text>
            </View>
          </View>

          {r ? (
            <>
              <View style={[st.stageRow]}>
                <Text style={st.roman}>II</Text>
                <View style={{ flex: 1 }}>
                  <Eyebrow>Where you arrived — in your words</Eyebrow>
                  <Text style={st.stageQuote}>“{r.arrived}”</Text>
                </View>
              </View>

              <View style={{ marginTop: 18, marginBottom: 4 }}>
                <GreekKey width={358} color="#4A4A4A" />
              </View>

              {r.assumptions.length > 0 && (
                <>
                  <Text style={st.h2}>Assumptions you examined</Text>
                  {r.assumptions.map((a, i) => (
                    <View key={a.text} style={[st.assRow, i < r.assumptions.length - 1 && st.divider]}>
                      <Text style={st.assText}>{a.text}</Text>
                      <View style={st.status}>
                        <Text style={st.statusText}>{STATUS[a.status]}</Text>
                      </View>
                    </View>
                  ))}
                </>
              )}

              {!!r.tension && <Quote eyebrow="A TENSION YOU NOTICED" text={r.tension} style={{ marginTop: 22 }} />}

              {r.perspective && other && (
                <View style={st.perspective}>
                  <Portrait source={other.portrait} size={36} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={st.perTitle}>Another perspective · {other.short}</Text>
                      <AITag />
                    </View>
                    <Text style={st.perText}>{r.perspective.text}</Text>
                    <Text style={st.perLabel}>{r.perspective.label ? `${r.perspective.label} · ` : ''}AI interpretation</Text>
                  </View>
                </View>
              )}

              {r.questions.length > 0 && (
                <>
                  <Text style={st.h2}>Questions to keep asking</Text>
                  {r.questions.map((q, i) => (
                    <View key={q} style={[st.qRow, i < r.questions.length - 1 && st.divider]}>
                      <Text style={st.qRoman}>{ROMAN[i]}</Text>
                      <Text style={st.qText}>{q}</Text>
                    </View>
                  ))}
                </>
              )}

              <View style={st.private}>
                <LockIcon />
                <Text style={st.privateText}>Private — only you can see this reflection.</Text>
              </View>
              <GradientButton
                label={saved ? 'Saved to Notebook ✓' : 'Save to Notebook'}
                onPress={() => saveToNotebook({ kind: 'reflection', title: `With ${p.name}: ${s.belief}`, body: reflectionText(s, r), source: { type: 'mentor', philosopherId: p.id }, sourceKey: `mentor:${s.id}` })}
                style={{ marginTop: 16 }}
              />
              <DarkButton label="Continue the dialogue" onPress={continueDialogue} style={{ marginTop: 12 }} />
            </>
          ) : error ? (
            <View style={{ marginTop: 20 }}>
              <ErrorCard
                text={error}
                onRetry={() => {
                  setError('');
                  setAttempt((n) => n + 1);
                }}
              />
            </View>
          ) : (
            <View style={{ marginTop: 24, gap: 18 }}>
              <Text style={st.writing}>Looking back over your answers…</Text>
              <SkeletonLines lines={3} />
              <SkeletonLines lines={5} />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  meta: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.6, color: '#9A9A9A', marginTop: 22 },
  title: { fontFamily: fonts.serif, fontSize: 26, color: '#fff', marginTop: 10 },
  stageRow: { flexDirection: 'row', gap: 16, paddingTop: 14 },
  roman: { width: 26, fontFamily: fonts.serif, fontSize: 14.5, color: '#fff', marginTop: 1 },
  stageQuote: { fontFamily: fonts.serif, fontSize: 17.5, lineHeight: 25, color: '#EDEDED', marginTop: 6 },
  h2: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff', marginTop: 24, marginBottom: 6 },
  assRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, gap: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#2A2A2A' },
  assText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: '#E5E5E5' },
  status: { height: 26, paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, borderColor: '#5A5A5A', justifyContent: 'center' },
  statusText: { fontFamily: fonts.regular, fontSize: 12.5, color: '#fff' },
  perspective: { flexDirection: 'row', gap: 12, marginTop: 22, backgroundColor: '#161616', borderRadius: 14, borderWidth: 1, borderColor: '#2A2A2A', padding: 14 },
  perTitle: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
  perText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: '#D8D8D8', marginTop: 4 },
  perLabel: { fontFamily: fonts.italic, fontSize: 12, color: '#8A8A8A', marginTop: 6 },
  qRow: { flexDirection: 'row', gap: 16, paddingVertical: 12 },
  qRoman: { width: 26, fontFamily: fonts.serif, fontSize: 14.5, color: '#7C7C7C' },
  qText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: '#E5E5E5' },
  private: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
  privateText: { fontFamily: fonts.regular, fontSize: 12.5, color: '#8A8A8A' },
  writing: { fontFamily: fonts.italic, fontSize: 13, color: '#8C8C8C' },
});
