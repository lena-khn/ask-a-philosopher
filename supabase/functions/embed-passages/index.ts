// Supabase Edge Function: fills in each passage's "meaning fingerprint" (chat quality, stage 4), using
// Supabase's built-in gte-small model — runs here, no outside service, no cost. The chat function
// makes the same kind of fingerprint for each question and finds the passages closest in meaning.
//
// Called repeatedly (by a signed-in session) until it answers { done: true }. It only ever fills in
// missing fingerprints, so calling it more than needed does no harm. Body: { worker, workers, batch }.
import { createClient } from 'npm:@supabase/supabase-js@2';

// deno-lint-ignore no-explicit-any
const model = new (globalThis as any).Supabase.ai.Session('gte-small');

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const BUDGET_MS = 1200;

/** The same text preparation as the chat function uses for questions (gte-small reads ~512 tokens). */
export const embedText = (t: string) => t.replace(/[_=*]/g, '').replace(/\s+/g, ' ').trim().slice(0, 1500);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) return json({ error: 'Please log in.' }, 401);

    const body = await req.json().catch(() => ({}));
    const workers = Math.max(1, Math.min(16, Number(body.workers ?? 1)));
    const worker = Math.max(0, Math.min(workers - 1, Number(body.worker ?? 0)));
    const batch = Math.max(1, Math.min(32, Number(body.batch ?? 8)));

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: rows, error } = await admin.rpc('passages_to_embed', { p_limit: batch, p_worker: worker, p_workers: workers });
    if (error) throw error;
    if (!rows?.length) return json({ done: true, embedded: 0 });

    // The free plan allows ~2 s of compute per call: stop early and save what is done, rather than fail
    // and lose the whole batch (the rest is picked up by the next call).
    const started = Date.now();
    const out: { id: number; e: string }[] = [];
    for (const r of rows as { id: number; content: string }[]) {
      if (out.length && Date.now() - started > BUDGET_MS) break;
      const e = (await model.run(embedText(r.content), { mean_pool: true, normalize: true })) as number[];
      out.push({ id: r.id, e: `[${e.map((x) => x.toFixed(5)).join(',')}]` });
    }
    const { data: n, error: err2 } = await admin.rpc('set_passage_embeddings', { p_rows: out });
    if (err2) throw err2;
    return json({ done: false, embedded: n });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
