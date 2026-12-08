// 1:1 chat — matches Figma "Chat — Friedrich Nietzsche" (125:153170), one template for every philosopher.
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Sheet } from '@/components/dialogue';
import { SendInput } from '@/components/send-input';
import { BackCircle, GradientButton, shortTitle } from '@/components/figma';
import { DotGrid, Portrait } from '@/components/ui';
import { BOOKS } from '@/data/books';
import { byId } from '@/data/philosophers';
import {
  KIND_LABEL,
  LimitReachedError,
  askPhilosopher,
  deleteConversation,
  getChatMeta,
  loadConversation,
  makeMsg,
  reportAnswer,
  saveConversation,
  setChatMeta,
  threadId,
  type ChatMeta,
  type ChatMode,
  type ChatMsg,
  type Source,
} from '@/lib/chat';

import { LimitCard } from '@/components/limit-card';
import { useScreenInsets } from '@/lib/layout';
import { archiveChat, saveToNotebook } from '@/lib/notebook';
import { colors, fonts } from '@/theme/tokens';

const STARTERS: Record<string, string[]> = {
  socrates: ['What is a good life?', 'How do I know what I really believe?'],
  'marcus-aurelius': ['How do I stay calm under pressure?', 'How should I deal with difficult people?'],
  nietzsche: ['How do I find my own values?', 'Why do people follow the crowd?'],
  seneca: ['Why do I never have enough time?', 'How do I control my anger?'],
  epictetus: ['What is actually in my control?', 'How do I stop worrying about others’ opinions?'],
  plato: ['What is justice?', 'What is the allegory of the cave about?'],
  aristotle: ['How do I build good habits?', 'What makes a true friend?'],
  alexander: ['How do I make a bold decision?', 'What makes a great leader?'],
  buddha: ['Why do I keep suffering over the same things?', 'How do I let go of anger?'],
  bacon: ['How do I know if I’m fooling myself?', 'What do you mean by idols of the mind?'],
  napoleon: ['How do you decide fast under pressure?', 'What was your biggest mistake?'],
  emerson: ['How do I learn to trust myself?', 'Why is it so hard to be different?'],
  jung: ['What is the shadow?', 'I keep having the same dream. Why?'],
  wollstonecraft: ['Why did you write for women’s rights?', 'Can love and independence go together?'],
  'ibn-sina': ['What is the soul?', 'How do reason and faith fit together?'],
};

const REPORT_REASONS: { id: 'inaccurate' | 'out_of_character' | 'harmful' | 'other'; label: string }[] = [
  { id: 'inaccurate', label: 'A quote or fact is wrong' },
  { id: 'out_of_character', label: 'Doesn’t sound like this philosopher' },
  { id: 'harmful', label: 'Harmful or unsafe' },
  { id: 'other', label: 'Something else' },
];

function SheetRow({ label, onPress, danger, icon }: { label: string; onPress: () => void; danger?: boolean; icon: string }) {
  const c = danger ? '#E0726A' : '#EDEDED';
  const p = { stroke: c, strokeWidth: 1.3, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.sheetRow, pressed && { opacity: 0.6 }]}>
      <Svg width={18} height={18} viewBox="0 0 18 18">
        {icon === 'plus' && <Path d="M9 3v12M3 9h12" {...p} />}
        {icon === 'search' && <><Circle cx={8} cy={8} r={5} {...p} /><Path d="M12 12l3.5 3.5" {...p} /></>}
        {icon === 'pencil' && <Path d="M12.2 3.6a1.7 1.7 0 012.4 2.4l-8.3 8.3-3.3.8.8-3.3zM10.8 5l2.4 2.4" {...p} />}
        {icon === 'pin' && <Path d="M11 2.5l4.5 4.5-2.5 1-3 3 .5 3-1.5 1.5-7-7L3.5 7l3 .5 3-3zM2.5 15.5l4-4" {...p} />}
        {icon === 'trash' && <Path d="M3 5h12M7 5V3.5h4V5M5 5l.8 10h6.4L13 5" {...p} />}
        {icon === 'copy' && <><Path d="M6 6h8v9H6z" {...p} /><Path d="M4 12V3h8" {...p} /></>}
        {icon === 'bookmark' && <Path d="M5 3h8v12l-4-3-4 3V3z" {...p} />}
        {icon === 'regen' && <Path d="M14 9a5 5 0 11-1.5-3.6M14 3v3h-3" {...p} />}
        {icon === 'share' && <Path d="M9 11V3M6 5.5L9 2.5l3 3M4 9v6h10V9" {...p} />}
        {icon === 'flag' && <Path d="M4 16V3M4 3h9l-2 3.5 2 3.5H4" {...p} />}
      </Svg>
      <Text style={[s.sheetRowText, { color: c }]}>{label}</Text>
    </Pressable>
  );
}

/** Not "Interpretation of … · AI interpretation": say it once. */
const sourceTitle = (src: Source) => {
  const label = src.label.replace(/^(ai )?interpretation (of|based on|from)\s+/i, '').trim();
  return label.toLowerCase().includes(KIND_LABEL[src.kind].toLowerCase()) ? label : `${label} · ${KIND_LABEL[src.kind]}`;
};

const DEFAULT_STARTERS = ['What was the hardest moment of your life?', 'Can I tell you about something that’s bothering me?'];

function SourceCard({ src }: { src: Source }) {
  const canOpen = !!src.bookId;
  return (
    <View style={s.source}>
      <Svg width={18} height={18} viewBox="0 0 18 18"><Path d="M9 4.5C7.4 3.4 5.4 3 3 3.2v10c2.4-.2 4.4.2 6 1.3 1.6-1.1 3.6-1.5 6-1.3v-10c-2.4-.2-4.4.2-6 1.3zM9 4.5v10" stroke={colors.gold} strokeWidth={1.2} fill="none" strokeLinejoin="round" /></Svg>
      <View style={{ flex: 1 }}>
        <Text style={s.sourceTitle} numberOfLines={2}>{sourceTitle(src)}</Text>
        {src.kind === 'quotation' && src.text ? <Text style={s.sourceQuote} numberOfLines={3}>“{src.text}”</Text> : null}
        <Text style={s.sourceNote}>{src.kind === 'quotation' ? 'Exact words, checked against the source' : src.kind === 'interpretation' ? 'AI interpretation, not a quotation' : src.kind === 'uncertain' ? 'The record is unclear here' : 'Paraphrase of a documented teaching'}</Text>
      </View>
      {canOpen && (
        <Text accessibilityRole="button" style={s.open} onPress={() => router.push({ pathname: '/reader/[id]', params: { id: src.bookId!, ...(src.paragraph != null ? { at: String(src.paragraph), mark: '1' } : {}) } })}>
          Open
        </Text>
      )}
    </View>
  );
}

export default function Chat() {
  // `book`: this book's own conversation with the philosopher ("Discuss" → New chat / Continue).
  // `from`: their general conversation, opened from a book (so the philosopher knows which book).
  const { id, book: bookId, from } = useLocalSearchParams<{ id: string; book?: string; from?: string }>();
  const aboutBook = BOOKS.find((b) => b.id === (bookId || from));
  const about = aboutBook ? shortTitle(aboutBook.title) : undefined;
  const p = byId(id);
  // Where this conversation is stored: the philosopher's general chat, or the book's chat.
  const thread = threadId(id, bookId && aboutBook ? aboutBook.id : undefined);
  const insets = useScreenInsets();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Free plan: today's messages are used up, or this philosopher is part of Premium.
  const [limit, setLimit] = useState<'limit' | 'premium' | null>(null);
  // This screen is the open chat; Mentor and Debate have screens of their own.
  const mode: ChatMode = 'chat';
  const [showAbout, setShowAbout] = useState(true);
  /** Raised when the conversation is cleared, so a late reply can't bring the old one back. */
  const convo = useRef(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [meta, setMeta] = useState<ChatMeta>({});
  const [sheet, setSheet] = useState<null | 'options' | 'rename' | 'delete' | 'new' | 'report'>(null);
  const [menuMsg, setMenuMsg] = useState<ChatMsg | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [editing, setEditing] = useState<ChatMsg | null>(null);
  const [toast, setToast] = useState('');
  // A book's chat is named after the book unless they rename it.
  const title = meta.title || (thread !== id ? about : undefined);

  useEffect(() => {
    if (!p) return;
    loadConversation(thread).then((all) => {
      setMessages(all);
      // The app was closed before an answer came: offer to ask again.
      if (all.at(-1)?.role === 'user') setFailed(true);
    });
    getChatMeta().then((all) => setMeta(all[thread] ?? {}));
  }, [p, thread]);

  function flash(t: string) {
    setToast(t);
    setTimeout(() => setToast(''), 1800);
  }

  if (!p) return null;

  /** Ask again for the last unanswered message (Figma "Failed AI reply" state). */
  async function retry() {
    if (busy || !p) return;
    setFailed(false);
    setNotice(null);
    setLimit(null);
    setBusy(true);
    try {
      const r = await askPhilosopher({ philosopherId: p.id, mode, history: messages, about });
      const all = [...messages, makeMsg('assistant', r.reply, { sources: r.sources, followups: r.followups })];
      setMessages(all);
      saveConversation(thread, all);
    } catch (e) {
      if (e instanceof LimitReachedError) setLimit(e.message === 'premium' ? 'premium' : 'limit');
      else setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function send(body: string) {
    const q = body.trim();
    if (!q || busy || !p) return;
    setText('');
    setNotice(null);
    setLimit(null);
    setFailed(false);
    setShowAbout(false);
    const turn = convo.current;
    const mine = makeMsg('user', q, { mode });
    const base = editing ? messages.slice(0, Math.max(0, messages.findIndex((m) => m.id === editing.id))) : messages;
    setEditing(null);
    const next = [...base, mine];
    setMessages(next);
    saveConversation(thread, next);
    setBusy(true);
    try {
      const r = await askPhilosopher({ philosopherId: p.id, mode, history: next, about });
      if (turn !== convo.current) return;
      const reply = makeMsg('assistant', r.reply, { sources: r.sources, followups: r.followups });
      const all = [...next, reply];
      setMessages(all);
      saveConversation(thread, all);
    } catch (e) {
      if (e instanceof LimitReachedError) setLimit(e.message === 'premium' ? 'premium' : 'limit');
      else setFailed(true);
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const shown = search?.trim() ? messages.filter((m) => m.text.toLowerCase().includes(search.trim().toLowerCase())) : messages;

  async function regenerate(m: ChatMsg) {
    if (!p || busy) return;
    const idx = messages.findIndex((x) => x.id === m.id);
    const before = messages;
    const history = messages.slice(0, idx);
    setMessages(history);
    setBusy(true);
    setFailed(false);
    try {
      const r = await askPhilosopher({ philosopherId: p.id, mode, history, about });
      const all = [...history, makeMsg('assistant', r.reply, { sources: r.sources, followups: r.followups })];
      setMessages(all);
      saveConversation(thread, all);
    } catch (e) {
      // Keep the answer they had rather than losing it.
      setMessages(before);
      if (e instanceof LimitReachedError) setLimit(e.message === 'premium' ? 'premium' : 'limit');
      else flash('No new answer came back, so your old one is kept.');
    } finally {
      setBusy(false);
    }
  }

  async function startNewChat() {
    if (!p) return;
    convo.current += 1;
    await archiveChat(thread, p.name, title);
    setMeta(await setChatMeta(thread, { title: undefined }));
    setMessages([]);
    setFailed(false);
    setNotice(null);
    setLimit(null);
    setEditing(null);
    setSheet(null);
    flash('New chat started — the old one is in your Notebook');
  }

  async function removeChat() {
    if (!p) return;
    convo.current += 1;
    await deleteConversation(thread);
    setSheet(null);
    if (router.canGoBack()) router.back();
    else router.replace('/chat');
  }

  async function sendReport(reason: (typeof REPORT_REASONS)[number]['id']) {
    if (!p || !menuMsg) return;
    const msg = menuMsg;
    setSheet(null);
    setMenuMsg(null);
    try {
      await reportAnswer(p.id, msg.text, reason);
      flash('Thanks — reported. We review every report.');
    } catch {
      flash('Couldn’t send the report. Check your connection and try again.');
    }
  }

  async function shareMsg(m: ChatMsg) {
    if (!p) return;
    const text = `“${m.text}”\n— ${p.name} (AI interpretation), Ask a Philosopher`;
    setMenuMsg(null);
    if (Platform.OS === 'web' && !(navigator as { share?: unknown }).share) {
      await Clipboard.setStringAsync(text);
      flash('Copied to share');
    } else Share.share({ message: text }).catch(() => {});
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior="padding">
      <DotGrid />
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + 10 }]}>
        <BackCircle />
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/philosopher/[id]', params: { id: p.id } })} style={s.headerMid}>
          <Portrait source={p.portrait} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={s.headerName} numberOfLines={1}>{p.name}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
              <View style={s.ai}><Text style={s.aiText}>AI</Text></View>
              <Text style={s.headerSub} numberOfLines={1}>{title || 'Private chat'}</Text>
            </View>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Chat options" hitSlop={7} onPress={() => setSheet('options')} style={s.options}>
          <Svg width={14} height={4} viewBox="0 0 14 4"><Circle cx={2} cy={2} r={1.4} fill="#fff" /><Circle cx={7} cy={2} r={1.4} fill="#fff" /><Circle cx={12} cy={2} r={1.4} fill="#fff" /></Svg>
        </Pressable>
      </View>

      {search !== null && (
        <View style={s.searchBar}>
          <Svg width={14} height={14} viewBox="0 0 18 18"><Circle cx={8} cy={8} r={5} stroke="#9C9C9C" strokeWidth={1.4} fill="none" /><Path d="M12 12l3.5 3.5" stroke="#9C9C9C" strokeWidth={1.4} strokeLinecap="round" /></Svg>
          <TextInput value={search} onChangeText={setSearch} autoFocus placeholder="Search in this chat" placeholderTextColor="rgba(255,255,255,0.35)" accessibilityLabel="Search in this chat" style={s.searchInput} />
          <Text style={s.searchCount}>{search.trim() ? `${shown.length} found` : ''}</Text>
          <Text accessibilityRole="button" onPress={() => setSearch(null)} style={s.searchDone}>Done</Text>
        </View>
      )}

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingTop: 22, gap: 12 }} onContentSizeChange={() => !search && scroll.current?.scrollToEnd({ animated: false })}>
        {messages.length === 0 && (
          <View style={s.intro}>
            <Portrait source={p.portrait} size={64} />
            <Text style={s.introTitle}>{thread !== p.id ? `${about}, with ${p.short}` : `Talk with ${p.short}`}</Text>
            <Text style={s.introText}>{p.tagline}. Talk about whatever is on your mind. Sources from the books appear under the replies.</Text>
            <View style={{ gap: 8, marginTop: 14, alignSelf: 'stretch' }}>
              {(STARTERS[p.id] ?? DEFAULT_STARTERS).map((q) => (
                <Pressable key={q} accessibilityRole="button" onPress={() => send(q)} style={s.follow}>
                  <Text style={s.followText}>{q} →</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {aboutBook && showAbout && !busy && (
          <View style={{ gap: 8, alignSelf: 'stretch' }}>
            <Text style={s.aboutText}>You came from {about}. Ask about it, or about anything.</Text>
            {[`What should I look for in ${about}?`, `What is ${about} really about?`].map((q) => (
              <Pressable key={q} accessibilityRole="button" onPress={() => send(q)} style={s.follow}>
                <Text style={s.followText}>{q} →</Text>
              </Pressable>
            ))}
          </View>
        )}

        {shown.map((m) =>
          m.role === 'user' ? (
            <View key={m.id} style={s.mineWrap}>
              {m.context && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/reader/[id]', params: { id: m.context!.bookId, at: String(m.context!.paragraph), mark: '1' } })}
                  style={s.ctx}>
                  <Text style={s.ctxLabel}>From {m.context.bookTitle}</Text>
                  <Text style={s.ctxText} numberOfLines={3}>“{m.context.text}”</Text>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" accessibilityHint="Long-press for options" onLongPress={() => setMenuMsg(m)} delayLongPress={350} style={[s.mine, editing?.id === m.id && { opacity: 0.55 }]}>
                <Text style={s.mineText}>{m.text}</Text>
              </Pressable>
            </View>
          ) : (
            <View key={m.id} style={s.theirsRow}>
              <Portrait source={p.portrait} size={26} />
              <View style={{ flex: 1, gap: 8 }}>
                <Pressable accessibilityRole="button" accessibilityHint="Long-press for options" onLongPress={() => setMenuMsg(m)} delayLongPress={350} style={s.theirs}>
                  <Text style={s.theirsText}>{m.text}</Text>
                </Pressable>
                {(m.sources ?? []).map((src, i) => <SourceCard key={i} src={src} />)}
              </View>
            </View>
          ),
        )}

        {busy && (
          <View style={s.theirsRow}>
            <Portrait source={p.portrait} size={26} />
            <View style={[s.theirs, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
              <ActivityIndicator size="small" color="#9C9C9C" />
              <Text style={[s.theirsText, { color: '#9C9C9C' }]}>{p.short} is thinking…</Text>
            </View>
          </View>
        )}

        {!busy && !editing && !search && lastAssistant?.followups?.length && messages.at(-1)?.id === lastAssistant.id ? (
          <View style={{ gap: 6, marginLeft: 34 }}>
            {lastAssistant.followups.map((q) => (
              <Pressable key={q} accessibilityRole="button" onPress={() => send(q)} style={s.follow}>
                <Text style={s.followText}>{q} →</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {failed && !busy && (
          <View style={s.theirsRow}>
            <Portrait source={p.portrait} size={26} />
            <View style={s.failed}>
              <Text style={s.failedTitle}>{p.short} couldn’t reply</Text>
              <Text style={s.failedText}>No answer came back — the philosophers may be busy for a minute, or you’re offline. Your message is saved.</Text>
              <Pressable accessibilityRole="button" onPress={retry} style={s.retry}>
                <Text style={s.retryText}>Try again</Text>
              </Pressable>
            </View>
          </View>
        )}

        {notice && (
          <View style={s.notice}>
            <Text style={s.noticeText}>{notice}</Text>
          </View>
        )}
        {limit && <LimitCard portrait={p.portrait} name={p.short} kind={limit} />}
      </ScrollView>

      {/* Mode switch + disclaimer + composer */}
      <View style={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 16 }}>
        <View style={s.segments}>
          {(['chat', 'mentor', 'debate'] as const).map((m) => (
            <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: mode === m }} onPress={() => m !== 'chat' && router.push({ pathname: '/philosopher/[id]', params: { id: p.id, start: m } })} style={[s.segment, mode === m && s.segmentOn]}>
              <Text style={[s.segmentText, mode === m && { color: '#0E0E0E' }]}>{m[0].toUpperCase() + m.slice(1)}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={s.disclaimer}>{p.short} is an AI interpretation and can be wrong. Check the sources.</Text>
        {editing && (
          <View style={s.editing}>
            <Text style={s.editingText} numberOfLines={1}>Editing your message — {p.short} will answer again</Text>
            <Text
              accessibilityRole="button"
              onPress={() => {
                setEditing(null);
                setText('');
              }}
              style={s.editingCancel}>
              Cancel
            </Text>
          </View>
        )}
        <View style={s.input}>
          <SendInput
            value={text}
            onChangeText={setText}
            placeholder={`Ask ${p.short}…`}
            placeholderTextColor="rgba(255,255,255,0.30)"
            accessibilityLabel={`Message ${p.short}`}
            multiline
            onSend={() => send(text)}
            style={s.inputText}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => send(text)} disabled={!text.trim() || busy} style={[s.send, (!text.trim() || busy) && { opacity: 0.4 }]}>
            <Svg width={14} height={14} viewBox="0 0 14 14"><Path d="M7 12V2.5M3 6.3L7 2.3l4 4" stroke="#0E0E0E" strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
        </View>
      </View>

      {!!toast && (
        <View pointerEvents="none" style={[s.toast, { bottom: insets.bottom + 150 }]}>
          <Text style={s.toastText}>{toast}</Text>
        </View>
      )}

      {sheet === 'options' && (
        <Sheet onClose={() => setSheet(null)}>
          <Text style={s.sheetTitle}>{title || `Chat with ${p.short}`}</Text>
          <SheetRow icon="plus" label={thread !== p.id ? `New chat about ${about}` : `New chat with ${p.short}`} onPress={() => setSheet(messages.length ? 'new' : null)} />
          <SheetRow icon="search" label="Search in this chat" onPress={() => (setSheet(null), setSearch(''))} />
          <SheetRow icon="pencil" label="Rename chat" onPress={() => (setRenameText(title ?? ''), setSheet('rename'))} />
          <SheetRow
            icon="pin"
            label={meta.pinned ? 'Unpin from Chats' : 'Pin to top of Chats'}
            onPress={async () => {
              setMeta(await setChatMeta(thread, { pinned: !meta.pinned }));
              setSheet(null);
              flash(meta.pinned ? 'Unpinned' : 'Pinned to the top of Chats');
            }}
          />
          <SheetRow icon="trash" danger label="Delete chat" onPress={() => setSheet('delete')} />
        </Sheet>
      )}

      {sheet === 'rename' && (
        <Sheet onClose={() => setSheet(null)}>
          <Text style={s.sheetTitle}>Rename chat</Text>
          <TextInput value={renameText} onChangeText={setRenameText} autoFocus maxLength={40} placeholder={`Chat with ${p.short}`} placeholderTextColor="rgba(255,255,255,0.3)" accessibilityLabel="Chat name" style={s.renameInput} />
          <GradientButton
            label="Save"
            onPress={async () => {
              setMeta(await setChatMeta(thread, { title: renameText.trim() || undefined }));
              setSheet(null);
            }}
            style={{ marginTop: 16 }}
          />
        </Sheet>
      )}

      {sheet === 'new' && (
        <Sheet onClose={() => setSheet(null)}>
          <Text style={s.sheetTitle}>Start a new chat with {p.short}?</Text>
          <Text style={s.sheetText}>Your current conversation is saved to your Notebook first, so nothing is lost.</Text>
          <GradientButton label="Start new chat" onPress={startNewChat} style={{ marginTop: 16 }} />
        </Sheet>
      )}

      {sheet === 'delete' && (
        <Sheet onClose={() => setSheet(null)}>
          <Text style={s.sheetTitle}>Delete this chat?</Text>
          <Text style={s.sheetText}>All {messages.length} messages with {p.short} are removed from this phone. This can’t be undone.</Text>
          <Pressable accessibilityRole="button" onPress={removeChat} style={s.dangerBtn}>
            <Text style={s.dangerText}>Delete chat</Text>
          </Pressable>
          <Text accessibilityRole="button" onPress={() => setSheet(null)} style={s.cancel}>Keep it</Text>
        </Sheet>
      )}

      {menuMsg && sheet !== 'report' && (
        <Sheet onClose={() => setMenuMsg(null)}>
          <View style={s.preview}>
            <Text style={s.previewText} numberOfLines={2}>{menuMsg.text}</Text>
          </View>
          <SheetRow
            icon="copy"
            label="Copy"
            onPress={async () => {
              await Clipboard.setStringAsync(menuMsg.text);
              setMenuMsg(null);
              flash('Copied');
            }}
          />
          {menuMsg.role === 'assistant' ? (
            <>
              <SheetRow
                icon="bookmark"
                label="Save to Notebook"
                onPress={async () => {
                  // The question they asked names the note, so saved answers can be told apart.
                  const asked = messages.slice(0, messages.findIndex((x) => x.id === menuMsg.id)).findLast((x) => x.role === 'user')?.text.trim();
                  const title = asked ? `${p.short}: “${asked.length > 60 ? `${asked.slice(0, 60).trimEnd()}…` : asked}”` : `A thought from ${p.short}`;
                  await saveToNotebook({ kind: 'saved_answer', title, body: menuMsg.text, source: { type: 'Saved answer', philosopherId: p.id }, sourceKey: `answer:${menuMsg.id}` });
                  setMenuMsg(null);
                  flash('Saved to your Notebook');
                }}
              />
              {menuMsg.id === lastAssistant?.id && (
                <SheetRow
                  icon="regen"
                  label="Regenerate answer"
                  onPress={() => {
                    const m = menuMsg;
                    setMenuMsg(null);
                    regenerate(m);
                  }}
                />
              )}
              <SheetRow icon="share" label="Share" onPress={() => shareMsg(menuMsg)} />
              <SheetRow icon="flag" danger label="Report a problem with this answer" onPress={() => setSheet('report')} />
            </>
          ) : (
            <SheetRow
              icon="pencil"
              label="Edit message"
              onPress={() => {
                setEditing(menuMsg);
                setText(menuMsg.text);
                setMenuMsg(null);
              }}
            />
          )}
        </Sheet>
      )}

      {sheet === 'report' && menuMsg && (
        <Sheet onClose={() => (setSheet(null), setMenuMsg(null))}>
          <Text style={s.sheetTitle}>What’s wrong with this answer?</Text>
          <Text style={s.sheetText}>Reports are private. Moderators use them to fix quotes and voices.</Text>
          {REPORT_REASONS.map((r) => (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => sendReport(r.id)} style={s.reason}>
              <Text style={s.reasonText}>{r.label}</Text>
            </Pressable>
          ))}
        </Sheet>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#282828', backgroundColor: colors.background },
  headerMid: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerName: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff' },
  headerSub: { fontFamily: fonts.regular, fontSize: 12, color: '#8C8C8C' },
  ai: { backgroundColor: '#2C2C2C', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  aiText: { fontFamily: fonts.semibold, fontSize: 12, color: '#E5E5E5' },
  sheetTitle: { fontFamily: fonts.semibold, fontSize: 17, color: '#fff', marginBottom: 6 },
  sheetText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary, marginTop: 2 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  sheetRowText: { fontFamily: fonts.regular, fontSize: 15.5 },
  preview: { backgroundColor: '#262626', borderRadius: 12, padding: 12, marginBottom: 6 },
  previewText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 19, color: '#DADADA' },
  renameInput: { height: 46, borderRadius: 12, backgroundColor: '#262626', paddingHorizontal: 16, marginTop: 10, color: '#fff', fontFamily: fonts.regular, fontSize: 15.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  dangerBtn: { height: 50, borderRadius: 25, backgroundColor: '#C95D55', alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  dangerText: { fontFamily: fonts.semibold, fontSize: 15.5, color: '#fff' },
  cancel: { fontFamily: fonts.medium, fontSize: 14.5, color: '#E5E5E5', textAlign: 'center', marginTop: 14, padding: 6 },
  reason: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#2A2A2A' },
  reasonText: { fontFamily: fonts.regular, fontSize: 15.5, color: '#fff' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 18, marginTop: 10, height: 40, borderRadius: 20, backgroundColor: '#1C1C1C', paddingHorizontal: 14 },
  searchInput: { flex: 1, color: '#fff', fontFamily: fonts.regular, fontSize: 14.5, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  searchCount: { fontFamily: fonts.regular, fontSize: 12.5, color: '#9C9C9C' },
  searchDone: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff' },
  editing: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, paddingHorizontal: 4 },
  editingText: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, color: colors.gold },
  editingCancel: { fontFamily: fonts.semibold, fontSize: 13, color: '#fff' },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: '#EDEDED', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9 },
  toastText: { fontFamily: fonts.medium, fontSize: 13.5, color: '#0E0E0E' },
  options: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#1E1E1E', alignItems: 'center', justifyContent: 'center' },
  aboutText: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.gold },
  intro: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 8 },
  introTitle: { fontFamily: fonts.serif, fontSize: 22, color: '#fff', marginTop: 12 },
  introText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary, textAlign: 'center', marginTop: 6 },
  mineWrap: { alignItems: 'flex-end', gap: 6 },
  ctx: { maxWidth: '78%', borderLeftWidth: 2, borderLeftColor: colors.gold, paddingLeft: 10, paddingVertical: 2 },
  ctxLabel: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 0.6, color: '#9C9C9C' },
  ctxText: { fontFamily: fonts.serif, fontSize: 13.5, lineHeight: 18, color: '#D8D4CC', marginTop: 2 },
  mine: { maxWidth: '78%', backgroundColor: '#EDEDED', borderRadius: 18, borderBottomRightRadius: 4, paddingHorizontal: 15, paddingVertical: 10 },
  mineText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, color: '#0E0E0E' },
  theirsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: '88%' },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#1C1C1C', borderRadius: 18, borderTopLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10 },
  theirsText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, color: '#EDEDED' },
  source: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#161616', borderWidth: 1, borderColor: '#2C2C2C', borderRadius: 12, padding: 12 },
  sourceTitle: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#E5E5E5' },
  sourceQuote: { fontFamily: fonts.serif, fontSize: 13.5, lineHeight: 18, color: '#F0ECE4', marginTop: 4 },
  sourceNote: { fontFamily: fonts.regular, fontSize: 12, color: '#8C8C8C', marginTop: 3 },
  open: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#fff', padding: 6 },
  follow: { alignSelf: 'flex-start', borderWidth: 1, borderColor: '#3C3C3C', borderRadius: 14, paddingHorizontal: 13, paddingVertical: 8 },
  followText: { fontFamily: fonts.medium, fontSize: 13.5, color: '#DCDCDC' },
  failed: { flex: 1, borderWidth: 1, borderColor: 'rgba(201,93,85,0.45)', backgroundColor: 'rgba(201,93,85,0.06)', borderRadius: 16, borderTopLeftRadius: 4, padding: 12, gap: 6 },
  failedTitle: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.dangerText },
  failedText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  retry: { alignSelf: 'flex-start', height: 30, paddingHorizontal: 14, borderRadius: 15, backgroundColor: '#EDEDED', justifyContent: 'center', marginTop: 4 },
  retryText: { fontFamily: fonts.semibold, fontSize: 13, color: '#0E0E0E' },
  notice: { borderWidth: 1, borderColor: 'rgba(214,170,90,0.45)', borderRadius: 12, padding: 12, backgroundColor: 'rgba(214,170,90,0.06)' },
  noticeText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.textSecondary },
  segments: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: '#181818', borderRadius: 16, padding: 3, gap: 4 },
  segment: { height: 26, borderRadius: 13, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: '#EDEDED' },
  segmentText: { fontFamily: fonts.semibold, fontSize: 12.5, color: '#B4B4B4' },
  disclaimer: { fontFamily: fonts.regular, fontSize: 12, color: '#6E6E6E', textAlign: 'center', marginVertical: 8 },
  input: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 24, backgroundColor: '#1C1C1C', paddingLeft: 18, paddingRight: 6 },
  inputText: { flex: 1, maxHeight: 110, paddingTop: 13, paddingBottom: 13, color: '#fff', fontFamily: fonts.medium, fontSize: 14, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EDEDED', alignItems: 'center', justifyContent: 'center' },
});
