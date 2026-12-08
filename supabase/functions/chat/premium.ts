// The free plan (owner, 8 Dec 2026): 10 philosophers, 10 chat messages, 1 Mentor, 1 Debate and
// 1 Symposium a day. Premium (a Google Play subscription verified by the play-billing function) removes
// the limits and opens all 30 philosophers. Both switch on together with the secret LIMITS_ON=true.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const FREE_PLAN_ON = Deno.env.get('LIMITS_ON') === 'true';

let freeIds: Set<string> | null = null;
async function freePhilosophers(admin: SupabaseClient): Promise<Set<string>> {
  if (freeIds) return freeIds;
  const { data } = await admin.from('philosophers').select('id').eq('is_free', true);
  freeIds = new Set((data ?? []).map((r: { id: string }) => r.id));
  return freeIds;
}

export async function isPremium(admin: SupabaseClient, userId: string): Promise<boolean> {
  if (!FREE_PLAN_ON) return true; // free plan off: everyone has everything
  const { data } = await admin.rpc('is_premium', { p_user: userId });
  return data === true;
}

/** Every philosopher a request speaks to (1:1, debate, mentor, symposium speaker and members). */
export function philosophersIn(body: Record<string, unknown>): string[] {
  const ids = [body.philosopherId, body.speaker, ...(Array.isArray(body.members) ? body.members : [])];
  return ids.filter((x): x is string => typeof x === 'string' && x.length > 0);
}

/** True when a free user asks for a Premium philosopher. */
export async function needsPremium(admin: SupabaseClient, premium: boolean, body: Record<string, unknown>): Promise<boolean> {
  if (premium) return false;
  const free = await freePhilosophers(admin);
  return philosophersIn(body).some((id) => !free.has(id));
}
