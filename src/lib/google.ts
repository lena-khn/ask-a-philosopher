// "Continue with Google" through Supabase Auth (PKCE).
//
// Web: the page goes to Google and comes back to this site with ?code=…; the Supabase client
// (detectSessionInUrl on web) swaps the code for a session by itself.
// Phone: Google opens in an in-app browser tab, which closes when Google sends the person back to
// askaphilosopher://auth-callback (exp://…/--/auth-callback in Expo Go); we swap the code here.
// The redirect addresses must be in Supabase → Authentication → URL Configuration → Redirect URLs.
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

export type GoogleResult = { ok: true } | { ok: false; cancelled?: boolean; message?: string };

/** Pull ?code=… / #error_description=… out of the address Google sent us back to. */
function readReturnUrl(url: string) {
  const params = new URLSearchParams();
  const q = url.indexOf('?');
  const h = url.indexOf('#');
  if (q >= 0) new URLSearchParams(url.slice(q + 1, h > q ? h : undefined)).forEach((v, k) => params.set(k, v));
  if (h >= 0) new URLSearchParams(url.slice(h + 1)).forEach((v, k) => params.set(k, v));
  return { code: params.get('code'), error: params.get('error_description') ?? params.get('error') };
}

export async function continueWithGoogle(): Promise<GoogleResult> {
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
    });
    return error ? { ok: false, message: error.message } : { ok: true }; // the page now leaves for Google
  }

  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) return { ok: false, message: error?.message };

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return { ok: false, cancelled: true };

  const back = readReturnUrl(result.url);
  if (back.error) return { ok: false, message: back.error };
  if (!back.code) return { ok: false, message: 'Google didn’t send a sign-in code back. Please try again.' };
  const { error: swapError } = await supabase.auth.exchangeCodeForSession(back.code);
  return swapError ? { ok: false, message: swapError.message } : { ok: true }; // the auth guard moves you to Home
}
