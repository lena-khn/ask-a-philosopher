// Notebook — one saved reflection or summary, in full (private to you).
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LockIcon } from '@/components/dialogue';
import { DarkButton, HeaderBar } from '@/components/figma';
import { NotebookList } from '@/components/notebook-list';
import { DotGrid } from '@/components/ui';
import { deleteNote, useNotes } from '@/lib/notebook';
import { colors, fonts } from '@/theme/tokens';

export default function Notebook() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const notes = useNotes();
  const note = id ? notes.find((n) => n.id === id) : undefined;

  return (
    <View style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        <HeaderBar title="Notebook" />
        {note ? (
          <View style={{ paddingHorizontal: 22, marginTop: 24 }}>
            <Text style={s.kind}>{String(note.source.type ?? 'Reflection').toUpperCase()} · {new Date(note.createdAt).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}</Text>
            <Text style={s.title}>{note.title}</Text>
            <Text style={s.body} selectable>{note.body}</Text>
            <View style={s.private}>
              <LockIcon />
              <Text style={s.privateText}>Private — only you can see your Notebook.</Text>
            </View>
            <DarkButton
              label="Delete from Notebook"
              onPress={async () => {
                await deleteNote(note.id);
                router.back();
              }}
              style={{ marginTop: 18 }}
            />
          </View>
        ) : (
          <NotebookList />
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  kind: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.4, color: '#9A9A9A' },
  title: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 30, color: '#fff', marginTop: 8 },
  body: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 23, color: '#DADADA', marginTop: 16 },
  private: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24 },
  privateText: { fontFamily: fonts.regular, fontSize: 12.5, color: '#8A8A8A' },
});
