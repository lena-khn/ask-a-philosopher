// "Discuss" from a book (reader and book page). Each book gets its own conversation with the philosopher,
// named after the book, so it doesn't get mixed into their general chat.
//   No chat with them yet → opens the book's chat straight away.
//   Otherwise asks: continue (the book's chat if there is one, else the previous chat) or start a new one.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Sheet } from '@/components/dialogue';
import { GradientButton, shortTitle } from '@/components/figma';
import { Portrait } from '@/components/ui';
import { BOOKS } from '@/data/books';
import { byId } from '@/data/philosophers';
import { loadConversation, threadId, type ChatMsg } from '@/lib/chat';
import { archiveChat } from '@/lib/notebook';
import { colors, fonts } from '@/theme/tokens';

type Found = { book: ChatMsg[]; general: ChatMsg[] };

/** The name a book's chat goes by ("Meditations"). */
export function bookTitle(bookId?: string) {
  const b = bookId ? BOOKS.find((x) => x.id === bookId) : undefined;
  return b ? shortTitle(b.title) : undefined;
}

export function useDiscussBook(authorId: string | undefined, bookId: string | undefined): { discuss: () => void; sheet: ReactNode } {
  const [found, setFound] = useState<Found | null>(null);
  const p = authorId ? byId(authorId) : undefined;
  const meta = BOOKS.find((b) => b.id === bookId);
  const name = bookTitle(bookId) ?? '';

  const openBookChat = () => p && meta && router.push({ pathname: '/chat/[id]', params: { id: p.id, book: meta.id } });

  async function discuss() {
    if (!p || !meta) return;
    const [book, general] = await Promise.all([loadConversation(threadId(p.id, meta.id)), loadConversation(p.id)]);
    if (!book.length && !general.length) openBookChat();
    else setFound({ book, general });
  }

  if (!found || !p || !meta) return { discuss, sheet: null };
  const close = () => setFound(null);
  const hasBookChat = found.book.length > 0;
  const previous = hasBookChat ? found.book : found.general;
  const last = previous.at(-1);

  const sheet = (
    <Sheet onClose={close}>
      <View style={s.head}>
        <Portrait source={p.portrait} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Discuss {name}</Text>
          <Text style={s.sub}>with {p.name}</Text>
        </View>
      </View>
      {last && (
        <View style={s.last}>
          <Text style={s.lastLabel}>{hasBookChat ? `YOUR CHAT ABOUT ${name.toUpperCase()}` : `YOUR PREVIOUS CHAT WITH ${p.short.toUpperCase()}`}</Text>
          <Text style={s.lastText} numberOfLines={2}>
            {last.role === 'user' ? 'You: ' : `${p.short}: `}
            {last.text}
          </Text>
        </View>
      )}
      <GradientButton
        label={hasBookChat ? 'Continue this chat' : 'Continue a previous chat'}
        onPress={() => {
          close();
          if (hasBookChat) openBookChat();
          else router.push({ pathname: '/chat/[id]', params: { id: p.id, from: meta.id } });
        }}
        style={{ marginTop: 18 }}
      />
      <Pressable
        accessibilityRole="button"
        onPress={async () => {
          // A fresh start on this book: the old book chat goes to the Notebook first, as with any new chat.
          if (hasBookChat) await archiveChat(threadId(p.id, meta.id), p.name, name);
          close();
          openBookChat();
        }}
        style={({ pressed }) => [s.newBtn, pressed && { opacity: 0.85 }]}>
        <Text style={s.newText}>New chat about {name}</Text>
      </Pressable>
      <Text style={s.note}>{hasBookChat ? 'Starting fresh keeps your old conversation in your Notebook.' : `A new chat is kept apart from your other chats with ${p.short}, under the name “${name}”.`}</Text>
    </Sheet>
  );
  return { discuss, sheet };
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff' },
  sub: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textSecondary, marginTop: 2 },
  last: { backgroundColor: '#262626', borderRadius: 12, padding: 12, marginTop: 16, gap: 4 },
  lastLabel: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.6, color: '#9C9C9C' },
  lastText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: '#D8D8D8' },
  newBtn: { height: 52, borderRadius: 26, borderWidth: 1, borderColor: '#3C3C3C', backgroundColor: '#131313', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  newText: { fontFamily: fonts.semibold, fontSize: 15, color: '#E5E5E5' },
  note: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: '#8A8A8A', marginTop: 12 },
});
