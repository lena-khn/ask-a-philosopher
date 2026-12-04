// Notebook entries (reflections and summaries you saved), used on Profile and the Notebook page.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useNotes } from '@/lib/notebook';
import { colors, fonts } from '@/theme/tokens';

export function NotebookList() {
  const notes = useNotes();
  if (!notes.length) {
    return (
      <View style={s.empty}>
        <Text style={s.emptyTitle}>Your Notebook is empty</Text>
        <Text style={s.emptyText}>Finish a Mentor session, a debate or a symposium and tap “Save to Notebook” — your reflections will be kept here, private to you.</Text>
      </View>
    );
  }
  return (
    <View style={{ paddingHorizontal: 22, marginTop: 18, gap: 10 }}>
      {notes.map((n) => (
        <Pressable key={n.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/notebook', params: { id: n.id } })} style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}>
          <Text style={s.kind}>{String(n.source.type ?? 'Reflection').toUpperCase()} · {new Date(n.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}</Text>
          <Text style={s.title} numberOfLines={2}>{n.title}</Text>
          <Text style={s.body} numberOfLines={3}>{n.body.split('\n').filter(Boolean).slice(1).join(' ')}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  empty: { marginHorizontal: 22, marginTop: 28, padding: 20, borderRadius: 16, backgroundColor: '#161616', borderWidth: 1, borderColor: '#262626' },
  emptyTitle: { fontFamily: fonts.semibold, fontSize: 15, color: '#fff' },
  emptyText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 20, color: '#B5B5B5', marginTop: 6 },
  card: { backgroundColor: '#161616', borderRadius: 16, borderWidth: 1, borderColor: '#262626', padding: 16 },
  kind: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 1.2, color: '#9A9A9A' },
  title: { fontFamily: fonts.serif, fontSize: 18.5, lineHeight: 25, color: '#fff', marginTop: 6 },
  body: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textSecondary, marginTop: 6 },
});
