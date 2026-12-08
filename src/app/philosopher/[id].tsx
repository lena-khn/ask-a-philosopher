// Philosopher start page — matches Figma "Private conversations" start screens (87:125807).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { DotGrid, Portrait } from '@/components/ui';
import { Sheet } from '@/components/dialogue';
import { BackCircle, BookCover, GradientButton, TONE_ORDER } from '@/components/figma';
import { BOOKS } from '@/data/books';
import { FACTS, IDEAS } from '@/data/feed';
import { PROTECTED_BOOKS, findBookUrl } from '@/data/protected-books';
import { SCHOOL, byId } from '@/data/philosophers';
import { loadConversation, type ChatMsg } from '@/lib/chat';
import { useScreenInsets } from '@/lib/layout';
import { archiveChat } from '@/lib/notebook';
import { toggleFavourite, useProfile } from '@/lib/profile';
import { PLANS, TRIAL_DAYS, isLocked, usePremium } from '@/lib/premium';
import { newDebate, newMentor } from '@/lib/sessions';
import { colors, fonts } from '@/theme/tokens';

type Mode = 'chat' | 'debate' | 'mentor';

// Figma "Mentor — Quick start": suggestions under the input.
const MENTOR_SUGGESTIONS = ['Is ambition good?', 'Should I forgive?', 'What do I believe?'];

// Questions each philosopher argued about in their own works (used as "Debate me" suggestions).
const DEBATE_QUESTIONS: Record<string, string[]> = {
  nietzsche: ['Is compassion a strength or a weakness?', 'Do we need morality?', 'Is suffering good for us?'],
  'marcus-aurelius': ['Should we care what others think?', 'Is anger ever useful?', 'Does fame matter?'],
  socrates: ['Is it ever right to break the law?', 'Can virtue be taught?', 'Is the unexamined life worth living?'],
  plato: ['Should experts rule?', 'Is art good for us?', 'Is justice worth it if no one sees?'],
  aristotle: ['Is happiness a feeling or an activity?', 'Can you be too brave?', 'Do we need friends to be happy?'],
  epictetus: ['Are you free if your body is not?', 'Should we expect things to go well?', 'Is it ever right to complain?'],
  seneca: ['Is wealth bad for us?', 'Is life too short?', 'Is anger ever justified?'],
  alexander: ['Is ambition a virtue?', 'Is glory worth the cost?', 'Should a leader share every hardship?'],
  buddha: ['Is desire the cause of suffering?', 'Is there a lasting self?', 'Can anger ever be right?'],
  'ibn-sina': ['Is the soul separate from the body?', 'Can reason prove God exists?', 'Is a short, full life better?'],
  'lao-tzu': ['Is doing less better than doing more?', 'Should leaders stay in the background?', 'Is ambition harmful?'],
  confucius: ['Do we owe our parents obedience?', 'Do manners matter?', 'Should leaders lead by example?'],
  diogenes: ['Do we need possessions?', 'Should we follow social rules?', 'Is shame useful?'],
  epicurus: ['Is pleasure the goal of life?', 'Should we fear death?', 'Is a simple life a better life?'],
  kant: ['Is lying ever right?', 'Do results matter in morality?', 'Can we know the world as it is?'],
  schopenhauer: ['Is life mostly suffering?', 'Can art save us?', 'Is compassion the root of morality?'],
  descartes: ['Can we trust our senses?', 'Are mind and body separate?', 'Can we be certain of anything?'],
  kierkegaard: ['Is faith reasonable?', 'Should you follow the crowd?', 'Is anxiety a sign of freedom?'],
  'al-ghazali': ['Does reason have limits?', 'Is certainty possible?', 'Does intention matter more than action?'],
  'ibn-rushd': ['Can philosophy and religion agree?', 'Should everyone study philosophy?', 'Is the world eternal?'],
  machiavelli: ['Is it better to be feared or loved?', 'Do ends justify means?', 'Is fortune stronger than skill?'],
  musashi: ['Is discipline better than talent?', 'Should you depend on others?', 'Is strategy the same in all things?'],
  spinoza: ['Is free will an illusion?', 'Should we fight our emotions?', 'Is God the same as Nature?'],
  locke: ['Do we have rights by nature?', 'When may people overthrow a government?', 'Are we born knowing anything?'],
  bacon: ['Is knowledge power?', 'Can we trust our own minds?', 'Is revenge ever wise?'],
  napoleon: ['Is ambition worth the cost?', 'Does luck decide more than skill?', 'Can one person change history?'],
  emerson: ['Should you always trust yourself?', 'Is consistency a virtue?', 'Is society bad for the individual?'],
  jung: ['Do dreams mean something?', 'Do we choose who we are?', 'Should we embrace our dark side?'],
  wollstonecraft: ['Are men and women taught to be different?', 'Can love last without respect?', 'Is obedience a virtue?'],
  camus: ['Is life meaningless?', 'Should we hope?', 'Can Sisyphus be happy?'],
};
const DEFAULT_QUESTIONS = ['Is it better to be honest or kind?', 'Is ambition a virtue?', 'Does pleasure make a good life?'];

function ModeIcon({ mode, color }: { mode: Mode; color: string }) {
  const p = { stroke: color, strokeWidth: 1.3, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16">
      {mode === 'chat' && <Rect x={2.5} y={3} width={11} height={8} rx={2} {...p} />}
      {mode === 'chat' && <Path d="M5.5 11l-1.5 2.5L8 11" {...p} />}
      {mode === 'debate' && <Path d="M3 13L13 3M9 3h4v4M7 13H3V9" {...p} />}
      {mode === 'mentor' && (
        <>
          <Circle cx={8} cy={8} r={5.5} {...p} />
          <Path d="M6.4 6.4a1.7 1.7 0 113 1c-.6.4-1.4.8-1.4 1.6M8 11.2v.1" {...p} />
        </>
      )}
    </Svg>
  );
}

export default function PhilosopherStart() {
  const { id, start } = useLocalSearchParams<{ id: string; start?: string }>();
  const p = byId(id);
  const profile = useProfile();
  const plan = usePremium();
  const insets = useScreenInsets();
  const [past, setPast] = useState<{ count: number; last?: ChatMsg }>({ count: 0 });
  // Reload whenever this page comes back into view (the React Compiler memoizes this callback on `id`).
  useFocusEffect(() => {
    if (id) loadConversation(id).then((m) => setPast({ count: m.length, last: m[m.length - 1] }));
  });
  const [sheet, setSheet] = useState<'mentor' | 'debate' | 'chat' | null>(start === 'mentor' || start === 'debate' ? start : null);
  const [belief, setBelief] = useState('');
  const [question, setQuestion] = useState('');
  const [side, setSide] = useState('');
  const [starting, setStarting] = useState(false);
  if (!p) return null;
  const debateQs = DEBATE_QUESTIONS[p.id] ?? DEFAULT_QUESTIONS;

  async function beginMentor() {
    if (!belief.trim() || starting || !p) return;
    setStarting(true);
    const s = await newMentor(p.id, belief);
    setStarting(false);
    setSheet(null);
    setBelief('');
    router.push({ pathname: '/mentor/[id]', params: { id: s.id } });
  }

  async function beginDebate() {
    if (!question.trim() || starting || !p) return;
    setStarting(true);
    const s = await newDebate(p.id, question, side);
    setStarting(false);
    setSheet(null);
    setQuestion('');
    setSide('');
    router.push({ pathname: '/debate/[id]', params: { id: s.id } });
  }
  const fav = profile.favourites.includes(p.id);
  const books = BOOKS.filter((b) => b.featuring.includes(p.id) && b.language === 'en');
  const ideas = IDEAS.filter((i) => i.authorId === p.id);
  const facts = FACTS.filter((f) => f.authorId === p.id);
  const pron = p.id === 'wollstonecraft' ? 'her' : 'him';
  const he = p.id === 'wollstonecraft' ? 'She' : 'He';
  // Free plan: Premium philosophers show what Premium opens instead of the chat buttons.
  const locked = isLocked(p.id, plan);

  const modes: { mode: Mode; title: string; sub: string }[] = [
    { mode: 'chat', title: 'Chat', sub: `Ask ${pron} anything, one-on-one` },
    { mode: 'debate', title: 'Debate me', sub: `You argue one side, ${he.toLowerCase()} argues the other` },
    { mode: 'mentor', title: 'Mentor', sub: `${he} asks questions, you find the answer` },
  ];

  return (
    <View style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 22, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        <View style={{ marginLeft: 9, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <BackCircle />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fav ? `Remove ${p.short} from favourites` : `Add ${p.short} to favourites`}
            accessibilityState={{ selected: fav }}
            onPress={() => toggleFavourite(p.id)}
            hitSlop={7}
            style={[s.fav, fav && s.favOn]}>
            <Svg width={14} height={13} viewBox="0 0 20 18"><Path d="M10 17s-8-4.8-8-10.5A4.3 4.3 0 0110 3.8a4.3 4.3 0 018 2.7C18 12.2 10 17 10 17z" fill={fav ? '#0E0E0E' : 'none'} stroke={fav ? '#0E0E0E' : '#E6E6E6'} strokeWidth={1.6} strokeLinejoin="round" /></Svg>
            <Text style={[s.favText, fav && { color: '#0E0E0E' }]}>{fav ? 'Favourite' : 'Add to favourites'}</Text>
          </Pressable>
        </View>
        <View style={{ alignItems: 'center', marginTop: 12 }}>
          <Portrait source={p.portrait} size={132} />
          <Text style={s.name}>{p.name}</Text>
{locked ? (
            <View style={s.premiumTag}>
              <Svg width={9} height={10} viewBox="0 0 9 10"><Rect x={1} y={4.3} width={7} height={5} rx={1.2} fill="#1A1408" /><Path d="M2.6 4.3V3a1.9 1.9 0 013.8 0v1.3" stroke="#1A1408" strokeWidth={1} fill="none" /></Svg>
              <Text style={s.premiumTagText}>Premium</Text>
            </View>
          ) : (
                      <View style={s.private}>
              <Svg width={9} height={10} viewBox="0 0 9 10"><Rect x={1} y={4.3} width={7} height={5} rx={1.2} fill="#E5E5E5" /><Path d="M2.6 4.3V3a1.9 1.9 0 013.8 0v1.3" stroke="#E5E5E5" strokeWidth={1} fill="none" /></Svg>
              <Text style={s.privateText}>Private · only you</Text>
            </View>
          )}
          <Text style={s.lead}>{locked ? `${p.dates} · ${p.tagline}.` : `Just you and ${pron}. Nothing here is shared with the community.`}</Text>
        </View>

        {locked && (
          <View style={{ marginTop: 26 }}>
            <View style={s.withPremium}>
              <Text style={s.withEyebrow}>WITH PREMIUM</Text>
              {[`Chat with ${p.short}, with sources from ${pron === 'her' ? 'her' : 'his'} works`, `Mentor sessions and debates with ${pron}`, 'Every philosopher, with no daily limits'].map((t) => (
                <View key={t} style={s.withRow}>
                  <Text style={s.withCheck}>✓</Text>
                  <Text style={s.withText}>{t}</Text>
                </View>
              ))}
            </View>
            {books.length > 0 && (
              <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/book/[id]', params: { id: books[0].id } })} style={s.freeNow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.freeNowTitle}>Free for you now</Text>
                  <Text style={s.freeNowSub} numberOfLines={1}>Read {books[0].title} in the Library.</Text>
                </View>
                <Text style={s.freeNowOpen}>Open ›</Text>
              </Pressable>
            )}
            <GradientButton label={`Try Premium free for ${TRIAL_DAYS} days`} onPress={() => router.push('/premium' as never)} style={{ marginTop: 22 }} />
            <Text style={s.fine}>Then {PLANS.yearly.price}/year or {PLANS.monthly.price}/month. Cancel anytime.</Text>
          </View>
        )}

        <View style={{ gap: 10, marginTop: 28, display: locked ? 'none' : 'flex' }}>
          {modes.map((m, i) => {
            const primary = i === 0;
            return (
              <Pressable
                key={m.mode}
                accessibilityRole="button"
                accessibilityLabel={`${m.title}: ${m.sub}`}
                onPress={() => (m.mode === 'chat' ? (past.count ? setSheet('chat') : router.push({ pathname: '/chat/[id]', params: { id: p.id } })) : setSheet(m.mode))}
                style={({ pressed }) => [s.mode, primary ? s.modePrimary : s.modeDark, pressed && { opacity: 0.85 }]}>
                <View style={[s.modeIcon, { backgroundColor: primary ? '#0E0E0E' : '#131313' }]}>
                  <ModeIcon mode={m.mode} color={primary ? '#fff' : '#E5E5E5'} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.modeTitle, { color: primary ? '#0E0E0E' : '#fff' }]}>{m.title}</Text>
                  <Text style={[s.modeSub, { color: primary ? '#4A4A4A' : colors.textMuted }]}>{m.sub}</Text>
                </View>
                <Text style={[s.arrow, { color: primary ? '#0E0E0E' : '#C5C5C5' }]}>→</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={s.h2}>About</Text>
        <Text style={s.about}>{p.dates} · {SCHOOL[p.id]}</Text>
        <Text style={s.aboutBody}>{p.tagline}.</Text>
        {facts.map((f) => (
          <Text key={f.body} style={s.aboutBody}>• {f.body}</Text>
        ))}

        {ideas.length > 0 && <Text style={s.h2}>Key ideas</Text>}
        {ideas.map((i) => (
          <View key={i.title} style={s.idea}>
            <Text style={s.ideaTitle}>{i.title}</Text>
            <Text style={s.aboutBody}>{i.body}</Text>
          </View>
        ))}

        {books.length > 0 && <Text style={s.h2}>Books · {books.length}</Text>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          {books.map((b) => (
            <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={b.title} onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.id } })} style={{ width: 96 }}>
              <BookCover width={96} title={b.title} author={p.name} edition="" tone={TONE_ORDER[BOOKS.indexOf(b) % TONE_ORDER.length]} bookId={b.id} />
              <Text style={s.bookTitle} numberOfLines={2}>{b.title}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {books.length === 0 && !PROTECTED_BOOKS[p.id] && <Text style={s.aboutBody}>No free texts of {p.short} in the library yet — answers rely on documented teaching and are marked as such.</Text>}
        {PROTECTED_BOOKS[p.id] && (
          <>
            <Text style={s.h2}>Find {p.short}’s books</Text>
            <Text style={s.aboutBody}>{PROTECTED_BOOKS[p.id].why}</Text>
            <View style={s.findList}>
              {PROTECTED_BOOKS[p.id].books.map((b, i, all) => (
                <Pressable
                  key={b.title}
                  accessibilityRole="link"
                  accessibilityLabel={`Find ${b.title} on Open Library`}
                  onPress={() => Linking.openURL(findBookUrl(b.title, p.name)).catch(() => {})}
                  style={({ pressed }) => [s.findRow, i === all.length - 1 && { borderBottomWidth: 0 }, pressed && { opacity: 0.7 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.findTitle}>{b.title}</Text>
                    {!!b.note && <Text style={s.findNote}>{b.note}</Text>}
                  </View>
                  <Text style={s.findLink}>Find ↗</Text>
                </Pressable>
              ))}
            </View>
            <Text style={s.findNote}>Opens Open Library, a free non-profit library catalogue: borrow the book or see where to buy it.</Text>
          </>
        )}

        <Text style={[s.footer, { marginTop: 28 }]}>Private chats are never visible to anyone else.</Text>
      </ScrollView>

      {sheet === 'chat' && (
        <Sheet onClose={() => setSheet(null)}>
          <View style={s.sheetHead}>
            <Portrait source={p.portrait} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={s.sheetTitle}>You’ve talked with {p.short} before</Text>
              <Text style={s.sheetSub}>{past.count} message{past.count === 1 ? '' : 's'}{past.last ? ` · last ${new Date(past.last.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : ''}</Text>
            </View>
          </View>
          {past.last && (
            <View style={s.lastMsg}>
              <Text style={s.lastText} numberOfLines={2}>{past.last.role === 'user' ? 'You: ' : `${p.short}: `}{past.last.text}</Text>
            </View>
          )}
          <GradientButton
            label="Continue our conversation"
            onPress={() => {
              setSheet(null);
              router.push({ pathname: '/chat/[id]', params: { id: p.id } });
            }}
            style={{ marginTop: 18 }}
          />
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              await archiveChat(p.id, p.name);
              setPast({ count: 0 });
              setSheet(null);
              router.push({ pathname: '/chat/[id]', params: { id: p.id } });
            }}
            style={s.newChatBtn}>
            <Text style={s.newChatText}>Start a new chat</Text>
          </Pressable>
          <Text style={s.note}>Starting fresh keeps your old conversation in your Notebook.</Text>
        </Sheet>
      )}

      {sheet === 'mentor' && (
        <Sheet onClose={() => setSheet(null)}>
          <View style={s.sheetHead}>
            <Portrait source={p.portrait} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={s.sheetTitle}>Mentor mode</Text>
              <Text style={s.sheetSub}>{p.short} asks, you think. One question at a time.</Text>
            </View>
          </View>
          <Text style={s.label}>What would you like to examine?</Text>
          <TextInput
            value={belief}
            onChangeText={setBelief}
            placeholder="A belief, a choice, a question about your life…"
            placeholderTextColor="rgba(255,255,255,0.3)"
            accessibilityLabel="What would you like to examine?"
            multiline
            maxLength={240}
            style={s.serifInput}
          />
          <View style={s.chips}>
            {MENTOR_SUGGESTIONS.map((q) => (
              <Pressable key={q} accessibilityRole="button" onPress={() => setBelief(q)} style={s.chip}>
                <Text style={s.chipText}>{q}</Text>
              </Pressable>
            ))}
          </View>
          <GradientButton label={starting ? 'Starting…' : 'Begin'} onPress={beginMentor} disabled={!belief.trim() || starting} style={{ marginTop: 22 }} />
        </Sheet>
      )}

      {sheet === 'debate' && (
        <Sheet onClose={() => setSheet(null)}>
          <View style={s.sheetHead}>
            <Portrait source={p.portrait} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={s.sheetTitle}>Debate me</Text>
              <Text style={s.sheetSub}>You argue one side, {p.short} argues the other. 3 rounds.</Text>
            </View>
          </View>
          <Text style={s.label}>The question</Text>
          <TextInput
            value={question}
            onChangeText={setQuestion}
            placeholder="What should you two argue about?"
            placeholderTextColor="rgba(255,255,255,0.3)"
            accessibilityLabel="The debate question"
            maxLength={140}
            style={s.serifInput}
          />
          <View style={s.chips}>
            {debateQs.map((q) => (
              <Pressable key={q} accessibilityRole="button" onPress={() => setQuestion(q)} style={s.chip}>
                <Text style={s.chipText}>{q}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.label}>Your side</Text>
          <TextInput
            value={side}
            onChangeText={setSide}
            placeholder="In a few words, e.g. “Pity is a virtue”"
            placeholderTextColor="rgba(255,255,255,0.3)"
            accessibilityLabel="Your side"
            maxLength={60}
            style={s.plainInput}
          />
          <Text style={s.note}>{p.short} argues against you · no winner declared · you can end and get a summary anytime</Text>
          <GradientButton label={starting ? 'Starting…' : 'Start the debate'} onPress={beginDebate} disabled={!question.trim() || starting} style={{ marginTop: 16 }} />
        </Sheet>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  name: { fontFamily: fonts.serif, fontSize: 26, color: '#fff', marginTop: 16 },
  private: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 23, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', marginTop: 12 },
  privateText: { fontFamily: fonts.medium, fontSize: 12, color: '#E5E5E5' },
  lead: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, marginTop: 10, textAlign: 'center' },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 74, borderRadius: 18, paddingHorizontal: 16 },
  modePrimary: { backgroundColor: '#EDEDED' },
  modeDark: { backgroundColor: '#1C1C1C', borderWidth: 1, borderColor: '#313131' },
  modeIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  modeTitle: { fontFamily: fonts.semibold, fontSize: 15.5 },
  modeSub: { fontFamily: fonts.regular, fontSize: 12.5, marginTop: 4 },
  arrow: { fontFamily: fonts.medium, fontSize: 18, paddingHorizontal: 4 },
  fav: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: '#1E1E1E', borderWidth: 1, borderColor: '#313131' },
  favOn: { backgroundColor: '#EDEDED', borderColor: '#EDEDED' },
  favText: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#E6E6E6' },
  h2: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff', marginTop: 30, marginBottom: 10 },
  about: { fontFamily: fonts.medium, fontSize: 13.5, color: colors.gold },
  findList: { marginTop: 12, borderRadius: 14, borderWidth: 1, borderColor: '#2A2A2A', backgroundColor: '#141414', paddingHorizontal: 14 },
  findRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#232323' },
  findTitle: { fontFamily: fonts.medium, fontSize: 14.5, color: '#fff' },
  findNote: { fontFamily: fonts.italic, fontSize: 12, lineHeight: 17, color: colors.textMuted, marginTop: 6 },
  findLink: { fontFamily: fonts.semibold, fontSize: 13, color: colors.gold },
  aboutBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary, marginTop: 6 },
  idea: { backgroundColor: '#161616', borderRadius: 14, borderWidth: 1, borderColor: '#262626', padding: 14, marginBottom: 10 },
  ideaTitle: { fontFamily: fonts.serif, fontSize: 17, color: '#fff' },
  bookTitle: { fontFamily: fonts.semibold, fontSize: 12, color: '#fff', marginTop: 8 },
  footer: { fontFamily: fonts.regular, fontSize: 12.5, color: '#787878', textAlign: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sheetTitle: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff' },
  sheetSub: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textSecondary, marginTop: 2 },
  label: { fontFamily: fonts.medium, fontSize: 13.5, color: '#E5E5E5', marginTop: 20, marginBottom: 8 },
  serifInput: { minHeight: 48, borderRadius: 12, backgroundColor: '#262626', paddingHorizontal: 16, paddingVertical: 13, color: '#fff', fontFamily: fonts.serif, fontSize: 17, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  plainInput: { height: 44, borderRadius: 12, backgroundColor: '#262626', paddingHorizontal: 16, color: '#fff', fontFamily: fonts.regular, fontSize: 14.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { minHeight: 34, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 17, borderWidth: 1, borderColor: '#3A3A3A', backgroundColor: '#141414', justifyContent: 'center' },
  chipText: { fontFamily: fonts.regular, fontSize: 14, color: '#fff' },
  lastMsg: { backgroundColor: '#262626', borderRadius: 12, padding: 12, marginTop: 16 },
  lastText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: '#D8D8D8' },
  newChatBtn: { height: 52, borderRadius: 26, borderWidth: 1, borderColor: '#3C3C3C', backgroundColor: '#131313', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  newChatText: { fontFamily: fonts.semibold, fontSize: 15, color: '#E5E5E5' },
  note: { fontFamily: fonts.regular, fontSize: 12, color: '#8A8A8A', marginTop: 12 },
  premiumTag: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.gold, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginTop: 10 },
  premiumTagText: { fontFamily: fonts.medium, fontSize: 11, color: '#1A1408' },
  withPremium: { backgroundColor: '#1A1A1A', borderRadius: 14, padding: 14, gap: 10 },
  withEyebrow: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 1.4, color: colors.textMuted },
  withRow: { flexDirection: 'row', gap: 10 },
  withCheck: { fontFamily: fonts.medium, fontSize: 12, color: colors.gold },
  withText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: '#E5E5E5' },
  freeNow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: '#2A2A2A', borderRadius: 14, padding: 14 },
  freeNowTitle: { fontFamily: fonts.medium, fontSize: 13.5, color: '#fff' },
  freeNowSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  freeNowOpen: { fontFamily: fonts.medium, fontSize: 12.5, color: '#fff' },
  fine: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, textAlign: 'center', marginTop: 10 },
});
