import { Pochaevsk_400Regular } from '@expo-google-fonts/pochaevsk/400Regular';
import { PlusJakartaSans_200ExtraLight } from '@expo-google-fonts/plus-jakarta-sans/200ExtraLight';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_400Regular_Italic } from '@expo-google-fonts/plus-jakarta-sans/400Regular_Italic';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_600SemiBold_Italic } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold_Italic';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';

import '@/global.css';
import { MAX_CONTENT } from '@/lib/layout';
import { refreshPremium, resetPremium } from '@/lib/premium';
import { AuthProvider, useAuth } from '@/state/auth';
import { colors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();

// If a screen throws while drawing, show Expo Router's "Something went wrong / Retry" screen
// instead of closing the app.
export { ErrorBoundary } from 'expo-router';

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.background, card: colors.background } };

export default function RootLayout() {
  const [loaded, error] = useFonts({
    PlusJakartaSans_200ExtraLight,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_400Regular_Italic,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_600SemiBold_Italic,
    PlusJakartaSans_700Bold,
    Pochaevsk_400Regular,
  });

  // The sign-in check (AuthProvider) starts right away, while the fonts load.
  return (
    <AuthProvider>
      {!loaded && !error ? null : (
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          {/* Tablets and computers: one centred column, so screens keep their phone proportions. */}
          <View style={{ flex: 1, backgroundColor: colors.background }}>
            <View style={{ flex: 1, width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' }}>
              <RootNavigator />
            </View>
          </View>
        </ThemeProvider>
      )}
    </AuthProvider>
  );
}

function RootNavigator() {
  const { session, loading } = useAuth();

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // Premium: ask the server for this account's plan after sign-in; forget it on sign-out.
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) refreshPremium().catch(() => {});
    else resetPremium();
  }, [userId]);

  if (loading) return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'fade' }}>
      <Stack.Protected guard={!!session} redirectTo="/intro">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="reader/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="philosopher/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="chat/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="saved" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="book/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="philosophers" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="group/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="search" options={{ animation: 'fade' }} />
        <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/edit-profile" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/privacy" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/[page]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="premium" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="mentor/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="mentor/reflection/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="debate/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="debate/summary/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="symposium/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="symposium/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="symposium/summary/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="notebook" options={{ animation: 'slide_from_right' }} />
      </Stack.Protected>
      <Stack.Protected guard={!session} redirectTo="/">
        <Stack.Screen name="(auth)/intro" />
        <Stack.Screen name="(auth)/welcome" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="(auth)/sign-up" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="(auth)/sign-in" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="(auth)/verify" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="(auth)/reset" options={{ animation: 'slide_from_right' }} />
      </Stack.Protected>
    </Stack>
  );
}
