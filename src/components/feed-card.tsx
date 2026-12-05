// One card of the Home "Discover" feed, in the style of the Figma Discover cards
// (dark gradient, 1px #313131 border, radius 15).
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BookCover, TONE_ORDER } from '@/components/figma';
import { Portrait } from '@/components/ui';
import { BOOKS } from '@/data/books';
import { ART } from '@/data/daily';
import type { FeedItem } from '@/data/feed';
import { feedArt } from '@/data/feed-art';
import { byId } from '@/data/philosophers';
import { newSymposium } from '@/lib/sessions';
import { cardGradient, colors, fonts } from '@/theme/tokens';

const LABEL: Record<FeedItem['kind'], string> = {
  passage: 'FROM THE BOOKS',
  idea: 'IDEA',
  fact: 'DID YOU KNOW?',
  question: 'A QUESTION FOR TODAY',
  debate: 'DEBATE',
  book: 'BOOK TO READ',
  art: 'PHILOSOPHY IN ART',
  spotlight: 'PHILOSOPHER',
};

type Art = ReturnType<typeof feedArt>;

/** A painting across the top of a card, fading into it, with the painting's credit. */
function Banner({ art, height = 150 }: { art: Art; height?: number }) {
  return (
    <View style={[s.banner, { height }]}>
      <Image source={art.image} style={StyleSheet.absoluteFill} contentFit="cover" />
      <LinearGradient colors={['rgba(20,20,20,0)', 'rgba(20,20,20,0.9)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
      <Text style={s.bannerCredit} numberOfLines={1}>{art.credit}</Text>
    </View>
  );
}

function Card({ children, onPress, label, art, artHeight }: { children: React.ReactNode; onPress?: () => void; label: string; art?: Art; artHeight?: number }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} style={({ pressed }) => [s.outer, pressed && onPress && { opacity: 0.9 }]}>
      <LinearGradient {...cardGradient} style={s.card}>
        {art ? <Banner art={art} height={artHeight} /> : null}
        <Text style={s.label}>{label}</Text>
        {children}
      </LinearGradient>
    </Pressable>
  );
}

function Who({ id, sub }: { id: string; sub?: string }) {
  const p = byId(id);
  if (!p) return null;
  return (
    <View style={s.who}>
      <Portrait source={p.portrait} size={28} />
      <View style={{ flex: 1 }}>
        <Text style={s.whoName}>{p.name}</Text>
        {sub ? <Text style={s.whoSub} numberOfLines={1}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const openChat = (id: string) => router.push({ pathname: '/chat/[id]', params: { id } });

/** "Join the debate": start a Symposium on that question between the two philosophers shown. */
async function joinDebate(topic: string, members: string[]) {
  const sym = await newSymposium(topic, members);
  router.push({ pathname: '/symposium/[id]', params: { id: sym.id } });
}

export const FeedCard = memo(function FeedCard({ item }: { item: FeedItem }) {
  switch (item.kind) {
    case 'passage':
      return (
        <Card label={LABEL.passage} onPress={() => router.push({ pathname: '/reader/[id]', params: { id: item.bookId, at: String(item.paragraph), mark: '1' } })}>
          <Text style={s.quote} numberOfLines={9}>“{item.text}”</Text>
          <Who id={item.authorId} sub={`${item.title}${item.translator ? ` · tr. ${item.translator}` : ''}`} />
          <Text style={s.link}>Read in context →</Text>
        </Card>
      );
    case 'idea':
      return (
        <Card label={`${LABEL.idea} · ${item.school.toUpperCase()}`} onPress={() => openChat(item.authorId)} art={feedArt(item.authorId, item.key)}>
          <Text style={s.title}>{item.title}</Text>
          <Text style={s.body}>{item.body}</Text>
          <Who id={item.authorId} />
          <Text style={s.link}>Ask {byId(item.authorId)?.short} about it →</Text>
        </Card>
      );
    case 'fact':
      return (
        <Card label={LABEL.fact} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id: item.authorId } })} art={feedArt(item.authorId, item.key)} artHeight={120}>
          <Text style={s.body}>{item.body}</Text>
          <Who id={item.authorId} />
        </Card>
      );
    case 'question': {
      // The question sits on a painting, darkened so the words stay easy to read.
      const art = feedArt(item.authorId, item.key);
      return (
        <Pressable accessibilityRole="button" onPress={() => openChat(item.authorId)} style={({ pressed }) => [s.outer, pressed && { opacity: 0.9 }]}>
          <View style={s.questionCard}>
            <Image source={art.image} style={StyleSheet.absoluteFill} contentFit="cover" />
            <LinearGradient colors={['rgba(12,12,12,0.25)', 'rgba(12,12,12,0.8)', 'rgba(12,12,12,0.96)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
            <Text style={[s.label, { color: 'rgba(255,255,255,0.75)' }]}>{LABEL.question}</Text>
            <Text style={s.question}>{item.question}</Text>
            <Who id={item.authorId} sub={item.authorId === 'wollstonecraft' ? 'Think it through with her' : 'Think it through with him'} />
            <View style={s.questionFoot}>
              <Text style={s.link}>Talk it over →</Text>
              <Text style={s.credit} numberOfLines={1}>{art.credit}</Text>
            </View>
          </View>
        </Pressable>
      );
    }
    case 'debate': {
      const a = byId(item.a.id);
      const b = byId(item.b.id);
      return (
        <Card label={LABEL.debate} onPress={() => joinDebate(item.topic, [item.a.id, item.b.id])}>
          <Text style={s.title}>{item.topic}</Text>
          {[{ p: a, view: item.a.view }, { p: b, view: item.b.view }].map(({ p, view }, i) =>
            p ? (
              <View key={i} style={s.side}>
                <Portrait source={p.portrait} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={s.whoName}>{p.short}</Text>
                  <Text style={s.view}>{view}</Text>
                </View>
              </View>
            ) : null,
          )}
          <Text style={s.link}>Join the debate →</Text>
        </Card>
      );
    }
    case 'book': {
      const b = BOOKS.find((x) => x.id === item.bookId);
      if (!b) return null;
      const author = byId(b.author);
      return (
        <Card label={LABEL.book} onPress={() => router.push({ pathname: '/book/[id]', params: { id: b.id } })}>
          <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
            <BookCover width={70} title={b.title} author={author?.name ?? ''} edition="" tone={TONE_ORDER[BOOKS.indexOf(b) % TONE_ORDER.length]} bookId={b.id} />
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{b.title}</Text>
              <Text style={s.whoSub}>{b.writtenBy ?? author?.name}{b.translator ? ` · tr. ${b.translator}` : ''}</Text>
              <Text style={[s.whoSub, { marginTop: 6 }]}>About {b.minutes > 90 ? `${Math.round(b.minutes / 60)} hours` : `${b.minutes} minutes`} of reading · free</Text>
              <Text style={s.link}>Open the book →</Text>
            </View>
          </View>
        </Card>
      );
    }
    case 'art':
      return (
        <Card label={LABEL.art}>
          <Image source={ART[item.art].source} style={s.art} contentFit="cover" />
          <Text style={s.caption}>{ART[item.art].caption}</Text>
          <Text style={s.body}>{item.note}</Text>
        </Card>
      );
    case 'spotlight': {
      const p = byId(item.authorId);
      if (!p) return null;
      return (
        <Card label={LABEL.spotlight} onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id: p.id } })} art={feedArt(p.id, item.key)} artHeight={130}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <Portrait source={p.portrait} size={72} />
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{p.name}</Text>
              <Text style={s.whoSub}>{p.dates}</Text>
              <Text style={[s.body, { marginTop: 6 }]}>{p.tagline}.</Text>
            </View>
          </View>
          <Text style={s.link}>{p.free ? 'Start a conversation →' : p.id === 'wollstonecraft' ? 'Meet her →' : 'Meet him →'}</Text>
        </Card>
      );
    }
  }
});

const s = StyleSheet.create({
  outer: { marginHorizontal: 22, marginTop: 16 },
  banner: { marginHorizontal: -22, marginTop: -20, marginBottom: 4, justifyContent: 'flex-end', alignItems: 'flex-end', paddingHorizontal: 12, paddingBottom: 8 },
  bannerCredit: { fontFamily: fonts.italic, fontSize: 11, color: 'rgba(255,255,255,0.6)' },
  questionCard: { borderRadius: 15, borderWidth: 1, borderColor: '#313131', overflow: 'hidden', minHeight: 290, justifyContent: 'flex-end', paddingHorizontal: 22, paddingTop: 22, paddingBottom: 18, gap: 12, backgroundColor: '#141414' },
  questionFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  credit: { flexShrink: 1, fontFamily: fonts.italic, fontSize: 11, color: 'rgba(255,255,255,0.5)', textAlign: 'right' },
  card: { borderRadius: 15, borderWidth: 1, borderColor: '#313131', paddingHorizontal: 22, paddingTop: 20, paddingBottom: 20, gap: 12, overflow: 'hidden' },
  label: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: '#8C8C8C' },
  title: { fontFamily: fonts.serif, fontSize: 19, lineHeight: 24, color: '#fff' },
  body: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary },
  quote: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 24, color: '#F0ECE4' },
  question: { fontFamily: fonts.serif, fontSize: 21, lineHeight: 27, color: '#fff' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  whoName: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
  whoSub: { fontFamily: fonts.italic, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  link: { fontFamily: fonts.semibold, fontSize: 13, color: colors.gold },
  side: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 12, padding: 10 },
  view: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 2 },
  art: { width: '100%', height: 190, borderRadius: 12 },
  caption: { fontFamily: fonts.italic, fontSize: 12, color: '#8C8C8C' },
});
