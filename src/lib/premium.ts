// Premium (owner, 8 Dec 2026): $5.99 a month or a yearly plan, each with a 7-day free trial, sold
// through Google Play. Free plan: the 10 free philosophers, 10 chat messages, one Mentor OR one Debate (shared) and
// 1 Symposium a day. Premium opens all 30 philosophers and removes the daily limits.
//
// The app never unlocks Premium by itself: every purchase goes to the `play-billing` Edge Function,
// which checks it with Google and saves it; the `chat` function reads that before the free plan.
// The free plan itself is switched on by the server secret LIMITS_ON=true (reported here as
// `freePlanOn`), so nothing is locked until launch day and no app update is needed to flip it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { PHILOSOPHERS } from '@/data/philosophers';
import { supabase } from '@/lib/supabase';

export const PRODUCT_ID = 'premium';
export const PACKAGE_NAME = 'com.askaphilosopher.app';
export type PlanId = 'monthly' | 'yearly';

/** Prices shown until Google Play returns the local ones (USD; set the same in Play Console). */
export const PLANS: Record<PlanId, { price: string; amount: number; label: string; per: string }> = {
  monthly: { price: '$5.99', amount: 5.99, label: 'Monthly', per: 'month' },
  yearly: { price: '$24', amount: 24, label: 'Yearly', per: 'year' },
};
export const TRIAL_DAYS = 7;
/** Mentor and Debate share one session a day (owner, 8 Dec 2026). */
export const FREE_LIMITS = { chat: 10, session: 1, symposium: 1 };
export const ALL_COUNT = PHILOSOPHERS.length;
export const FREE_COUNT = PHILOSOPHERS.filter((p) => p.free).length;
/** Whole-number saving of the yearly plan against twelve months. */
export const YEARLY_SAVING = Math.round((1 - PLANS.yearly.amount / (PLANS.monthly.amount * 12)) * 100);

export type PremiumStatus = {
  premium: boolean;
  plan: PlanId | null;
  expiresAt: string | null;
  inTrial: boolean;
  autoRenewing: boolean;
  /** The server's free plan (limits + locked philosophers) is on. */
  freePlanOn: boolean;
};

const EMPTY: PremiumStatus = { premium: false, plan: null, expiresAt: null, inTrial: false, autoRenewing: false, freePlanOn: false };
const CACHE = 'premium:status';

// ── A tiny store, so every screen sees the same status ──
let current: PremiumStatus = EMPTY;
const listeners = new Set<() => void>();
function set(next: PremiumStatus) {
  current = next;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(CACHE, JSON.stringify(next)).catch(() => {});
}
AsyncStorage.getItem(CACHE)
  .then((raw) => {
    if (raw && current === EMPTY) {
      current = { ...EMPTY, ...JSON.parse(raw) };
      listeners.forEach((l) => l());
    }
  })
  .catch(() => {});

export function usePremium(): PremiumStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
}

/** A philosopher a free user can't open while the free plan is on. */
export function isLocked(philosopherId: string, s: PremiumStatus = current): boolean {
  if (!s.freePlanOn || s.premium) return false;
  return !PHILOSOPHERS.find((p) => p.id === philosopherId)?.free;
}

function normalise(raw: Partial<PremiumStatus> & { plan?: string | null }): PremiumStatus {
  return {
    premium: raw.premium === true,
    plan: raw.plan === 'monthly' || raw.plan === 'yearly' ? raw.plan : null,
    expiresAt: raw.expiresAt ?? null,
    inTrial: raw.inTrial === true,
    autoRenewing: raw.autoRenewing === true,
    freePlanOn: raw.freePlanOn === true,
  };
}

/** Asks the server for this account's plan. Offline: the last known status stays. */
export async function refreshPremium(): Promise<PremiumStatus> {
  const { data, error } = await supabase.functions.invoke('play-billing', { body: { action: 'status' } });
  if (!error && data) set(normalise(data));
  return current;
}

/** Signing out: forget the plan. */
export function resetPremium() {
  set(EMPTY);
}

// ── Google Play Billing (Android release builds only) ──
type Iap = typeof import('expo-iap');
let iap: Iap | null = null;
let ready: Promise<Iap | null> | null = null;
type SubOffer = { basePlanIdAndroid?: string | null; offerTokenAndroid?: string | null; id: string; displayPrice: string };
let offers: SubOffer[] = [];

export const billingAvailable = Platform.OS === 'android';

async function connect(): Promise<Iap | null> {
  if (!billingAvailable) return null;
  if (!ready) {
    ready = (async () => {
      try {
        const mod = await import('expo-iap');
        await mod.initConnection();
        mod.purchaseUpdatedListener((purchase) => {
          void confirm(purchase as { productId?: string; purchaseToken?: string | null });
        });
        iap = mod;
        return mod;
      } catch {
        ready = null; // Expo Go or no Play Store: try again next time
        return null;
      }
    })();
  }
  return ready;
}

let onDone: ((r: { ok: boolean; message?: string }) => void) | null = null;

/** Sends a purchase to the server; only a purchase Google confirms there unlocks Premium. */
async function confirm(purchase: { productId?: string; purchaseToken?: string | null }) {
  if (purchase.productId !== PRODUCT_ID || !purchase.purchaseToken) return;
  const { data, error } = await supabase.functions.invoke('play-billing', {
    body: { action: 'verify', productId: PRODUCT_ID, purchaseToken: purchase.purchaseToken },
  });
  if (error || !data) {
    onDone?.({ ok: false, message: 'Your purchase went through, but we couldn’t confirm it yet. Open Premium again in a minute, or tap Restore purchase.' });
    return;
  }
  set(normalise(data));
  try {
    await iap?.finishTransaction({ purchase: purchase as never, isConsumable: false });
  } catch {
    /* the server already acknowledged it with Google */
  }
  onDone?.({ ok: true });
}

/** Local prices from Google Play, e.g. { monthly: 'PKR 1,650', yearly: '…' }, when available. */
export async function loadPrices(): Promise<Partial<Record<PlanId, string>>> {
  const m = await connect();
  if (!m) return {};
  try {
    const products = (await m.fetchProducts({ skus: [PRODUCT_ID], type: 'subs' })) as { id: string; subscriptionOffers?: SubOffer[] }[] | null;
    offers = products?.find((p) => p.id === PRODUCT_ID)?.subscriptionOffers ?? [];
    const out: Partial<Record<PlanId, string>> = {};
    for (const plan of ['monthly', 'yearly'] as const) {
      // The base plan's own price (the trial offer's first phase is free).
      const base = offers.find((o) => o.basePlanIdAndroid === plan && (!o.id || o.id === plan));
      if (base?.displayPrice) out[plan] = base.displayPrice;
    }
    return out;
  } catch {
    return {};
  }
}

/** Opens Google Play's checkout. Resolves when the server has confirmed (or the buyer cancelled). */
export async function buy(plan: PlanId): Promise<{ ok: boolean; message?: string }> {
  const m = await connect();
  if (!m) return { ok: false, message: 'Premium can be bought in the Android app from Google Play.' };
  if (!offers.length) await loadPrices();
  // Prefer the free-trial offer for this plan; Google only gives it to people who haven't had one.
  const forPlan = offers.filter((o) => o.basePlanIdAndroid === plan && o.offerTokenAndroid);
  const offer = forPlan.find((o) => o.id && o.id !== plan) ?? forPlan[0];
  if (!offer?.offerTokenAndroid) return { ok: false, message: 'Premium isn’t available in Google Play yet. Please try again later.' };
  const { data } = await supabase.auth.getUser();
  return new Promise((resolve) => {
    onDone = (r) => {
      onDone = null;
      resolve(r);
    };
    m.purchaseErrorListener((e) => {
      if (!onDone) return;
      const cancelled = String((e as { code?: string }).code ?? '').toLowerCase().includes('cancel');
      onDone({ ok: false, message: cancelled ? undefined : 'Google Play couldn’t finish the purchase. You haven’t been charged.' });
    });
    m.requestPurchase({
      type: 'subs',
      request: {
        google: {
          skus: [PRODUCT_ID],
          subscriptionOffers: [{ sku: PRODUCT_ID, offerToken: offer.offerTokenAndroid! }],
          obfuscatedAccountId: data.user?.id ?? null,
        },
      },
    }).catch(() => onDone?.({ ok: false, message: 'Google Play couldn’t start the purchase. Please try again.' }));
  });
}

/** "Restore purchase": finds this Google account's Premium and links it to this sign-in. */
export async function restore(): Promise<{ ok: boolean; message: string }> {
  const m = await connect();
  if (!m) return { ok: false, message: 'Restore works in the Android app from Google Play.' };
  try {
    const owned = (await m.getAvailablePurchases()) as { productId?: string; purchaseToken?: string | null }[];
    const mine = owned.find((p) => p.productId === PRODUCT_ID && p.purchaseToken);
    if (!mine) return { ok: false, message: 'No Premium subscription found on this Google account.' };
    const { data, error } = await supabase.functions.invoke('play-billing', {
      body: { action: 'verify', productId: PRODUCT_ID, purchaseToken: mine.purchaseToken },
    });
    if (error || !data) return { ok: false, message: 'This subscription belongs to another account, or we couldn’t reach the server.' };
    set(normalise(data));
    return { ok: current.premium, message: current.premium ? 'Premium is back on this account.' : 'That subscription has ended.' };
  } catch {
    return { ok: false, message: 'Couldn’t reach Google Play. Check your connection and try again.' };
  }
}

/** Google Play's own page for this subscription: change payment, cancel. */
export async function manageInPlay() {
  const m = await connect();
  if (m) {
    try {
      await m.deepLinkToSubscriptions({ skuAndroid: PRODUCT_ID, packageNameAndroid: PACKAGE_NAME });
      return;
    } catch {
      /* fall back to the web page */
    }
  }
  const { Linking } = await import('react-native');
  await Linking.openURL(`https://play.google.com/store/account/subscriptions?sku=${PRODUCT_ID}&package=${PACKAGE_NAME}`);
}

/** "Change plan": Play handles switching between the monthly and yearly base plans. */
export const changePlan = manageInPlay;

export function formatDate(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Whole days until a date (0 when past or unknown). */
export function daysUntil(iso: string | null) {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}
