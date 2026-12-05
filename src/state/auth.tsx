// Session state for the whole app.
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { pullChatsWithin } from '@/lib/cloud';
import { claimDevice } from '@/lib/device-data';
import { supabase } from '@/lib/supabase';
import { pullProgress } from '@/state/storage';

type AuthState = { session: Session | null; loading: boolean };
const AuthContext = createContext<AuthState>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    // Bring this person's own data to the front before any screen reads it.
    const show = async (session: Session | null) => {
      if (session) {
        await claimDevice(session.user.id);
        // Chats saved in the account (from another phone or the web) arrive before the first screen
        // shows — but a slow network gets at most 2.5 s; the rest arrives in the background.
        await pullChatsWithin(session.user.id, 2500);
      }
      setState({ session, loading: false });
    };
    supabase.auth
      .getSession()
      .then(({ data }) => show(data.session))
      .catch(() => setState({ session: null, loading: false }));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return; // handled above
      // The hourly token refresh (and profile edits) keep the same person: just keep the new session.
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        setState({ session, loading: false });
        return;
      }
      show(session).then(() => {
        if (event === 'SIGNED_IN' && session) pullProgress(session.user.id);
      });
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Turns Supabase error messages into plain, friendly text. */
export function friendlyAuthError(message?: string): string {
  if (!message) return 'Something went wrong. Please try again.';
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password don’t match.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'There’s already an account with this email. Try logging in.';
  if (m.includes('password should be') || m.includes('weak')) return 'Please choose a longer password (at least 8 characters).';
  if (m.includes('expired') || (m.includes('invalid') && m.includes('token'))) return 'That code has expired or is wrong. Ask for a new one.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first — check your inbox for the code.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many tries. Please wait a minute and try again.';
  if (m.includes('network') || m.includes('fetch')) return 'You seem to be offline. Check your connection.';
  return message;
}
