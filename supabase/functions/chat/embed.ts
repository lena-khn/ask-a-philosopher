// One shared gte-small model for the whole function (passage search AND the reply checks).
// Loading the model costs CPU; two separate copies in one request pushed the function past its
// CPU limit (error 546, seen 7 Dec 2026). Each text is embedded at most once per server instance.
// deno-lint-ignore no-explicit-any
let model: any = null;
const cache = new Map<string, number[] | null>();

export async function embedVector(text: string): Promise<number[] | null> {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, 1500);
  if (!t) return null;
  if (cache.has(t)) return cache.get(t)!;
  let v: number[] | null = null;
  try {
    // deno-lint-ignore no-explicit-any
    model ??= new (globalThis as any).Supabase.ai.Session('gte-small');
    v = (await model.run(t, { mean_pool: true, normalize: true })) as number[];
  } catch {
    v = null; // model unavailable: callers fall back (keyword search, no semantic checks)
  }
  if (cache.size > 400) cache.clear();
  cache.set(t, v);
  return v;
}
