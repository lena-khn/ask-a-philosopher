// Supabase client. Uses the publishable key only; Row Level Security protects user data.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
if (!url || !key) throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY in .env');

export const supabase = createClient(url, key, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // PKCE for "Continue with Google"; on the web the page picks up ?code=… itself when Google sends people back.
    flowType: 'pkce',
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// Web: once the sign-in code Google sent back (?code=…) has been used, take it out of the address bar.
if (Platform.OS === 'web' && typeof window !== 'undefined' && /[?&]code=/.test(window.location.search)) {
  supabase.auth.getSession().finally(() => window.history.replaceState(null, '', window.location.pathname));
}

// Only refresh the session while the app is in the foreground (recommended for React Native).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
