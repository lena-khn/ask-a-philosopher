// Google Play subscriptions for Premium.
//
// POST { action: 'status' }                          → { premium, plan, expiresAt, inTrial, autoRenewing, freePlanOn }
// POST { action: 'verify', productId, purchaseToken } → checks the purchase with Google, saves it, acknowledges it,
//                                                       and returns the same shape as 'status'.
//
// The app never decides Premium on its own: only a purchase Google confirms here unlocks it, and the
// `chat` function reads the saved row (public.is_premium) before applying the free plan.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   GOOGLE_PLAY_SERVICE_ACCOUNT  the JSON key of a Google Cloud service account that has access to the
//                                app in Play Console (Users and permissions → "View financial data" and
//                                "Manage orders and subscriptions"). Steps: premium-setup.md in the project folder.
//   LIMITS_ON=true               turns the free plan on (daily limits + only 10 free philosophers).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const PACKAGE = 'com.askaphilosopher.app';
const PRODUCT = 'premium';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ---- Google service-account sign-in (OAuth 2 JWT bearer) ----
let cachedToken: { value: string; until: number } | null = null;

const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function googleToken(): Promise<string> {
  if (cachedToken && cachedToken.until > Date.now() + 60_000) return cachedToken.value;
  const raw = Deno.env.get('GOOGLE_PLAY_SERVICE_ACCOUNT');
  if (!raw) throw new Error('GOOGLE_PLAY_SERVICE_ACCOUNT is not set');
  const sa = JSON.parse(raw) as { client_email: string; private_key: string };
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  );
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error(`Google sign-in failed: ${res.status}`);
  const t = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: t.access_token, until: Date.now() + t.expires_in * 1000 };
  return t.access_token;
}

type SubscriptionV2 = {
  subscriptionState?: string;
  acknowledgementState?: string;
  lineItems?: { productId?: string; expiryTime?: string; autoRenewingPlan?: { autoRenewEnabled?: boolean }; offerDetails?: { basePlanId?: string; offerId?: string } }[];
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
};

async function fetchFromGoogle(token: string): Promise<SubscriptionV2 | null> {
  const access = await googleToken();
  const res = await fetch(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`,
    { headers: { Authorization: `Bearer ${access}` } },
  );
  if (res.status === 404 || res.status === 410 || res.status === 400) return null;
  if (!res.ok) throw new Error(`Google Play check failed: ${res.status}`);
  return (await res.json()) as SubscriptionV2;
}

async function acknowledge(productId: string, token: string) {
  const access = await googleToken();
  await fetch(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}:acknowledge`,
    { method: 'POST', headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' }, body: '{}' },
  );
}

// ---- Handler ----
// deno-lint-ignore no-explicit-any
type Admin = SupabaseClient<any, 'public', any>;

async function status(admin: Admin, userId: string) {
  const freePlanOn = Deno.env.get('LIMITS_ON') === 'true';
  const { data } = await admin.from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
  const { data: premium } = await admin.rpc('is_premium', { p_user: userId });
  return {
    premium: premium === true,
    plan: data?.base_plan ?? null,
    expiresAt: data?.expires_at ?? null,
    inTrial: data?.in_trial ?? false,
    autoRenewing: data?.auto_renewing ?? false,
    freePlanOn,
  };
}

async function save(admin: Admin, userId: string, token: string, sub: SubscriptionV2) {
  const item = sub.lineItems?.[0];
  if (!item?.expiryTime || !sub.subscriptionState) return;
  await admin.from('subscriptions').upsert(
    {
      user_id: userId,
      product_id: item.productId ?? PRODUCT,
      base_plan: item.offerDetails?.basePlanId ?? null,
      purchase_token: token,
      state: sub.subscriptionState,
      in_trial: !!item.offerDetails?.offerId && /trial/i.test(item.offerDetails.offerId),
      auto_renewing: item.autoRenewingPlan?.autoRenewEnabled ?? false,
      expires_at: item.expiryTime,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u } = await userClient.auth.getUser();
    if (!u.user) return json({ error: 'Please log in.' }, 401);
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const body = await req.json().catch(() => ({}));

    if (body.action === 'verify') {
      const token = typeof body.purchaseToken === 'string' ? body.purchaseToken.slice(0, 1000) : '';
      const productId = typeof body.productId === 'string' ? body.productId : PRODUCT;
      if (!token || productId !== PRODUCT) return json({ error: 'Unknown purchase.' }, 400);

      const sub = await fetchFromGoogle(token);
      if (!sub) return json({ error: 'Google Play doesn’t know this purchase.' }, 400);
      // The app passes the user's id as Play's obfuscated account id, so a token bought on one account
      // can't be claimed by another. Older or restored purchases may carry none.
      const owner = sub.externalAccountIdentifiers?.obfuscatedExternalAccountId;
      if (owner && owner !== u.user.id) return json({ error: 'This purchase belongs to another account.' }, 403);
      // One purchase token unlocks one account.
      const { data: taken } = await admin.from('subscriptions').select('user_id').eq('purchase_token', token).maybeSingle();
      if (taken && taken.user_id !== u.user.id) return json({ error: 'This purchase belongs to another account.' }, 403);

      await save(admin, u.user.id, token, sub);
      if (sub.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING') await acknowledge(productId, token);
      return json(await status(admin, u.user.id));
    }

    // 'status': refresh from Google when the saved plan has run out (renewals keep the same token).
    const { data: row } = await admin.from('subscriptions').select('purchase_token, expires_at').eq('user_id', u.user.id).maybeSingle();
    if (row && new Date(row.expires_at).getTime() < Date.now() && Deno.env.get('GOOGLE_PLAY_SERVICE_ACCOUNT')) {
      const sub = await fetchFromGoogle(row.purchase_token).catch(() => null);
      if (sub) await save(admin, u.user.id, row.purchase_token, sub);
    }
    return json(await status(admin, u.user.id));
  } catch (e) {
    console.error('play-billing:', e instanceof Error ? e.message : e);
    return json({ error: 'Something went wrong. Try again in a moment.' }, 500);
  }
});
