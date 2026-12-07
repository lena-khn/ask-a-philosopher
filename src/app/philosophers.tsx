// All philosophers ("See all" on Home). Tap one to open their page, or switch to
// "Make a group" to pick up to 5 and start a group chat.
// Opened with ?pick=favourites (Profile → Favourite philosophers → Add): tap several to tick them, then "Add".
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { HeaderBar } from '@/components/figma';
import { Toggle } from '@/components/toggle';
import { DotGrid, Portrait, PortraitStack } from '@/components/ui';
import { PHILOSOPHERS, SCHOOL } from '@/data/philosophers';
import { GROUP_DAILY_REPLIES, GROUP_MAX, LIMITS_ON, createGroup, type GroupSettings } from '@/lib/groups';
import { useContentWidth, useScreenInsets } from '@/lib/layout';
import { updateProfile, useProfile } from '@/lib/profile';
import { colors, fonts } from '@/theme/tokens';

function Check() {
  return (
    <View style={s.check}>
      <Svg width={11} height={11} viewBox="0 0 10 10"><Path d="M2 5.3l2 2 4-4.6" stroke="#0E0E0E" strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
    </View>
  );
}

function ToggleRow({ title, sub, value, onChange, last }: { title: string; sub: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return (
    <View style={[s.toggleRow, !last && s.toggleBorder]}>
      <View style={{ flex: 1 }}>
        <Text style={s.toggleTitle}>{title}</Text>
        <Text style={s.toggleSub}>{sub}</Text>
      </View>
      <Toggle value={value} onChange={onChange} label={title} />
    </View>
  );
}

export default function Philosophers() {
  const insets = useScreenInsets();
  const { width } = useContentWidth();
  const profile = useProfile();
  const favMode = useLocalSearchParams<{ pick?: string }>().pick === 'favourites';
  const [groupMode, setGroupMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  // Choosing favourites starts with the ones you already have ticked (tap to take one out).
  // Until the first tap it follows the saved profile, so a late-loading profile is never lost.
  const [favPicked, setFavPicked] = useState<string[] | null>(null);
  const chosen = favMode ? (favPicked ?? profile.favourites) : selected;
  const [settings, setSettings] = useState<GroupSettings>({ autoReply: true, respondToEachOther: true, brief: false });
  const [busy, setBusy] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [problem, setProblem] = useState('');

  const col = Math.floor((Math.min(width, 520) - 44) / 3);
  const size = Math.min(92, col - 22);

  const picking = groupMode || favMode;
  const added = favMode ? chosen.filter((id) => !profile.favourites.includes(id)) : [];
  const removed = favMode ? profile.favourites.filter((id) => !chosen.includes(id)) : [];

  function tap(id: string) {
    if (favMode) return setFavPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
    if (!groupMode) return router.push({ pathname: '/philosopher/[id]', params: { id } });
    if (!selected.includes(id) && selected.length >= GROUP_MAX) return setProblem(`A group can have up to ${GROUP_MAX} philosophers. Tap one to take them out first.`);
    setProblem('');
    setSelected((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]));
  }

  async function saveFavourites() {
    if (busy || (!added.length && !removed.length)) return;
    setBusy(true);
    // Keep the order they already had; new ones go at the end.
    await updateProfile({ favourites: [...profile.favourites.filter((id) => chosen.includes(id)), ...added] });
    setBusy(false);
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  }

  async function create() {
    if (selected.length < 2 || busy) return;
    setBusy(true);
    setProblem('');
    const names = selected.map((id) => PHILOSOPHERS.find((p) => p.id === id)!.short);
    const g = await createGroup(selected, settings, groupName.trim() || names.join(', '));
    setBusy(false);
    if (!g) return setProblem('The group couldn’t be saved on this device. Free up some space and try again.');
    router.replace({ pathname: '/group/[id]', params: { id: g.id } });
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={s.screen}>
      <DotGrid />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <HeaderBar title={favMode ? 'Favourite philosophers' : 'Philosophers'} />

        {!favMode && (
        <View style={s.segment}>
          {[
            ['Chat one-on-one', false],
            ['Make a group', true],
          ].map(([label, g]) => (
            <Pressable
              key={String(label)}
              accessibilityRole="tab"
              accessibilityState={{ selected: groupMode === g }}
              onPress={() => {
                setGroupMode(g as boolean);
                setSelected([]);
                setProblem('');
              }}
              style={[s.segBtn, groupMode === g && s.segOn]}>
              <Text style={[s.segText, groupMode === g && { color: '#0E0E0E' }]}>{label as string}</Text>
            </Pressable>
          ))}
        </View>
        )}

        <View style={s.sectionRow}>
          <Text style={s.section}>{favMode ? 'Choose your favourites' : groupMode ? 'Invite philosophers' : 'Chat with philosophers'}</Text>
          {groupMode && <Text style={s.count}>{selected.length} selected · up to {GROUP_MAX}</Text>}
          {favMode && <Text style={s.count}>{chosen.length} selected</Text>}
        </View>

        <View style={s.grid}>
          {PHILOSOPHERS.map((p) => {
            const on = chosen.includes(p.id);
            return (
              <Pressable
                key={p.id}
                accessibilityRole={picking ? 'checkbox' : 'button'}
                accessibilityState={picking ? { checked: on } : undefined}
                accessibilityLabel={`${p.name}, ${SCHOOL[p.id]}`}
                onPress={() => tap(p.id)}
                onLongPress={() => {
                  if (favMode) return tap(p.id);
                  if (!groupMode) setGroupMode(true);
                  setSelected((sel) => (sel.includes(p.id) ? sel : [...sel, p.id].slice(0, GROUP_MAX)));
                }}
                style={[s.item, { width: col }]}>
                <View style={[s.ring, { width: size + 8, height: size + 8, borderRadius: (size + 8) / 2 }, on && s.ringOn]}>
                  <Portrait source={p.portrait} size={size} />
                  {on && <Check />}
                </View>
                <Text style={s.name} numberOfLines={2}>{p.name}</Text>
                <Text style={s.school} numberOfLines={1}>{SCHOOL[p.id]}</Text>
              </Pressable>
            );
          })}
        </View>

        {favMode ? (
          <Text style={s.foot}>Tap the philosophers you like, then Add. Tap again to take one out.</Text>
        ) : groupMode ? (
          <>
            <Text style={[s.section, { marginLeft: 22, marginTop: 28 }]}>Group name</Text>
            <TextInput
              value={groupName}
              onChangeText={setGroupName}
              placeholder="e.g. Morning Stoics (optional)"
              placeholderTextColor="rgba(255,255,255,0.29)"
              maxLength={40}
              accessibilityLabel="Group name"
              style={s.nameInput}
            />
            <Text style={[s.section, { marginLeft: 22, marginTop: 24 }]}>How they talk</Text>
            <View style={{ marginHorizontal: 22, marginTop: 8 }}>
              <ToggleRow title="Reply automatically" sub="Philosophers answer without being mentioned" value={settings.autoReply} onChange={(v) => setSettings({ ...settings, autoReply: v })} />
              <ToggleRow title="Let them respond to each other" sub="Short back-and-forth between philosophers" value={settings.respondToEachOther} onChange={(v) => setSettings({ ...settings, respondToEachOther: v })} />
              <ToggleRow title="Keep it brief" sub="Shorter, conversational replies" value={settings.brief} onChange={(v) => setSettings({ ...settings, brief: v })} last />
            </View>
            <Text style={s.foot}>A relaxed space to think out loud — free{LIMITS_ON ? `, with ${GROUP_DAILY_REPLIES} philosopher replies a day` : ''}. For structured debates, use the Symposium.</Text>
          </>
        ) : (
          <Text style={s.foot}>Tap a philosopher to open their page. Long-press, or switch to “Make a group”, to chat with several at once.</Text>
        )}
      </ScrollView>

      {/* Choosing favourites: the button that saves them, always in reach. */}
      {favMode && (
        <View style={[s.bar, { paddingBottom: insets.bottom + 14 }]}>
          <View style={s.barRow}>
            {added.length > 0 && <PortraitStack sources={added.map((id) => PHILOSOPHERS.find((p) => p.id === id)!.portrait)} size={34} />}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: (!added.length && !removed.length) || busy }}
              disabled={(!added.length && !removed.length) || busy}
              onPress={saveFavourites}
              style={{ flex: 1, opacity: (!added.length && !removed.length) || busy ? 0.45 : 1 }}>
              <LinearGradient colors={colors.primaryGradient} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.cta}>
                <Text style={s.ctaText}>
                  {busy ? 'Saving…' : removed.length ? 'Save favourites' : added.length ? `Add ${added.length} to favourites` : 'Tap philosophers to add'}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      )}

      {/* Always in reach: who you've picked, and the button that starts the group. */}
      {groupMode && (
        <View style={[s.bar, { paddingBottom: insets.bottom + 14 }]}>
          {!!problem && <Text style={s.problem}>{problem}</Text>}
          <View style={s.barRow}>
            {selected.length > 0 && <PortraitStack sources={selected.map((id) => PHILOSOPHERS.find((p) => p.id === id)!.portrait)} size={34} />}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: selected.length < 2 || busy }}
              disabled={selected.length < 2 || busy}
              onPress={create}
              style={{ flex: 1, opacity: selected.length < 2 || busy ? 0.45 : 1 }}>
              <LinearGradient colors={colors.primaryGradient} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.cta}>
                <Text style={s.ctaText}>{busy ? 'Creating…' : selected.length === 0 ? 'Pick at least 2' : selected.length === 1 ? 'Pick one more' : `Create group (${selected.length})`}</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  segment: { flexDirection: 'row', alignSelf: 'center', backgroundColor: '#181818', borderRadius: 20, padding: 3, gap: 4, marginTop: 26 },
  segBtn: { height: 34, borderRadius: 17, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#EDEDED' },
  segText: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#B4B4B4' },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, marginTop: 30 },
  section: { fontFamily: fonts.medium, fontSize: 17.5, color: '#fff' },
  count: { fontFamily: fonts.regular, fontSize: 12.5, color: '#9C9C9C' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 22, marginTop: 14, rowGap: 22 },
  item: { alignItems: 'center' },
  ring: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: '#EDEDED' },
  check: { position: 'absolute', top: 0, right: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: '#EDEDED', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.background },
  name: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18, color: '#fff', marginTop: 10, textAlign: 'center' },
  school: { fontFamily: fonts.regular, fontSize: 12, color: '#9C9C9C', marginTop: 3, textAlign: 'center' },
  nameInput: { marginHorizontal: 22, marginTop: 10, height: 49, borderRadius: 62, backgroundColor: '#1C1C1C', paddingHorizontal: 20, color: '#fff', fontFamily: fonts.medium, fontSize: 15, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  toggleBorder: { borderBottomWidth: 1, borderBottomColor: '#262626' },
  toggleTitle: { fontFamily: fonts.medium, fontSize: 14.5, color: '#fff' },
  toggleSub: { fontFamily: fonts.regular, fontSize: 12, color: '#9C9C9C', marginTop: 3 },
  bar: { borderTopWidth: 1, borderTopColor: '#282828', backgroundColor: colors.background, paddingHorizontal: 22, paddingTop: 12, gap: 10 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  problem: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.gold },
  cta: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontFamily: fonts.medium, fontSize: 17, color: '#1E1E1E' },
  foot: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: '#8C8C8C', textAlign: 'center', marginHorizontal: 30, marginTop: 14 },
});
