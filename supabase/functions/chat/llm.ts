// Free open-model engines for philosopher replies.
//
// Order of preference (each has its own free daily quota, so together they go further):
//   1. Groq   — openai/gpt-oss-120b, qwen/qwen3.8-27b, openai/gpt-oss-20b (very fast; no data kept by default)
//   2. Cloudflare Workers AI — openai/gpt-oss-120b again (same model as Groq, so the voice stays the same;
//      10,000 free "neurons" a day ≈ 70 replies; Cloudflare doesn't train on or keep what we send)
//   3. OpenRouter free models — Gemma 4 31B, Nemotron 3 Ultra, then OpenRouter's own free router
// A model that answers 429 (rate limited) is skipped until its retry-after time passes.
//
// Secrets (set in Supabase → Edge Functions → Secrets, never in the app):
//   GROQ_API_KEY, CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID, OPENROUTER_API_KEY
//   (any one is enough; more = more free replies per day). An engine without its secret is simply skipped.
// Optional overrides (comma-separated model IDs): GROQ_MODELS, CLOUDFLARE_MODELS, OPENROUTER_MODELS
//
// Free limits checked on 28 Nov 2026 (they change — see ai-replies.md):
//   Groq free plan, per model: 30 requests/min, 1,000 requests/day, 8,000 tokens/min, 200,000 tokens/day.
//   OpenRouter :free models: 20 requests/min; 50 requests/day (1,000/day once $10 of credit was ever bought).
//   Cloudflare Workers AI (checked 5 Dec 2026): 10,000 neurons/day free, reset 00:00 UTC; gpt-oss-120b costs
//   31,818 neurons per million input tokens and 68,182 per million output tokens.

export type ChatTurn = { role: 'system' | 'user' | 'assistant'; content: string };
type Format = 'schema' | 'json' | 'none';
type Engine = { provider: 'groq' | 'cloudflare' | 'openrouter'; model: string; format: Format; reasoning?: boolean };

const DEFAULT_GROQ = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
const DEFAULT_CLOUDFLARE = ['@cf/openai/gpt-oss-120b'];
const DEFAULT_OPENROUTER = ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'];

// What each model supports, so we only send parameters it accepts.
const FORMAT: Record<string, Format> = {
  'openai/gpt-oss-120b': 'schema',
  'openai/gpt-oss-20b': 'schema',
  'qwen/qwen3.8-27b': 'schema',
  '@cf/openai/gpt-oss-120b': 'json',
  'google/gemma-4-31b-it:free': 'json',
  'google/gemma-4-26b-a4b-it:free': 'json',
  'openrouter/free': 'json',
};

const list = (env: string, fallback: string[]) =>
  (Deno.env.get(env) ?? '').split(',').map((s) => s.trim()).filter(Boolean).length
    ? (Deno.env.get(env) as string).split(',').map((s) => s.trim()).filter(Boolean)
    : fallback;

export function engines(): Engine[] {
  const groq: Engine[] = [];
  const cloudflare: Engine[] = [];
  const openrouter: Engine[] = [];
  if (Deno.env.get('GROQ_API_KEY')) {
    for (const model of list('GROQ_MODELS', DEFAULT_GROQ)) groq.push({ provider: 'groq', model, format: FORMAT[model] ?? 'json', reasoning: model.startsWith('openai/gpt-oss') });
  }
  if (Deno.env.get('CLOUDFLARE_API_TOKEN') && Deno.env.get('CLOUDFLARE_ACCOUNT_ID')) {
    for (const model of list('CLOUDFLARE_MODELS', DEFAULT_CLOUDFLARE)) cloudflare.push({ provider: 'cloudflare', model, format: FORMAT[model] ?? 'none', reasoning: model.includes('gpt-oss') });
  }
  if (Deno.env.get('OPENROUTER_API_KEY')) {
    for (const model of list('OPENROUTER_MODELS', DEFAULT_OPENROUTER)) openrouter.push({ provider: 'openrouter', model, format: FORMAT[model] ?? 'none' });
  }
  // The same strong model on Cloudflare comes before Groq's smaller models: when Groq's gpt-oss-120b is
  // busy, the voice should stay the same rather than drop to a weaker model (7 Dec 2026 samples: the
  // three blandest replies all came from gpt-oss-20b).
  return [...groq.slice(0, 1), ...cloudflare, ...groq.slice(1), ...openrouter];
}

const ENDPOINT: Record<Engine['provider'], () => string> = {
  groq: () => 'https://api.groq.com/openai/v1/chat/completions',
  cloudflare: () => `https://api.cloudflare.com/client/v4/accounts/${Deno.env.get('CLOUDFLARE_ACCOUNT_ID')}/ai/v1/chat/completions`,
  openrouter: () => 'https://openrouter.ai/api/v1/chat/completions',
};
const KEY: Record<Engine['provider'], string> = { groq: 'GROQ_API_KEY', cloudflare: 'CLOUDFLARE_API_TOKEN', openrouter: 'OPENROUTER_API_KEY' };

// Models that recently said "slow down", and when they can be tried again (kept while this server instance lives).
const coolingUntil = new Map<string, number>();

function retryAfterMs(res: Response): number {
  const ra = Number(res.headers.get('retry-after'));
  if (ra > 0) return Math.min(ra, 3600) * 1000;
  const reset = res.headers.get('x-ratelimit-reset');
  if (reset && /^\d+$/.test(reset)) {
    const ms = Number(reset) > 1e12 ? Number(reset) - Date.now() : Number(reset) * 1000;
    if (ms > 0) return Math.min(ms, 3600_000);
  }
  return 60_000;
}

export class AllBusyError extends Error {}

/**
 * Ask the first available free engine. Returns the raw text and which model answered.
 * Tries the next engine on rate limits, timeouts and server errors.
 */
export type CompleteOptions = {
  /** Bookkeeping steps (test grading): start with the small, fast model so the
   *  strong model's free quota is kept for the replies people read. */
  small?: boolean;
  /** Lower for extraction and grading, where consistency matters more than voice. */
  temperature?: number;
  /** Engines to pass over (one just sent back something unreadable). */
  skip?: string[];
};

export async function complete(messages: ChatTurn[], schema: Record<string, unknown>, maxTokens = 900, opts: CompleteOptions = {}): Promise<{ text: string; model: string }> {
  const ordered = engines();
  const all = opts.small ? [...ordered.filter((e) => e.model.endsWith('gpt-oss-20b')), ...ordered.filter((e) => !e.model.endsWith('gpt-oss-20b'))] : ordered;
  if (!all.length) throw new Error('No AI key set: add GROQ_API_KEY, CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID, or OPENROUTER_API_KEY as Supabase secrets.');
  let lastError = 'no engine answered';

  for (const e of all) {
    const id = `${e.provider}:${e.model}`;
    if ((coolingUntil.get(id) ?? 0) > Date.now() || opts.skip?.includes(id)) continue;

    // Reasoning models think before they write; that thinking counts against max_tokens, so give it room.
    const body: Record<string, unknown> = { model: e.model, messages, max_tokens: maxTokens + (e.reasoning ? 500 : 0), temperature: opts.temperature ?? 0.8 };
    if (e.format === 'schema') body.response_format = { type: 'json_schema', json_schema: { name: 'reply', strict: true, schema } };
    if (e.format === 'json') body.response_format = { type: 'json_object' };
    // 'low' (8 Dec 2026, owner: "too slow"): the persona's doctrine and lens now carry the thinker's way of
    // reasoning, so the model needs less private thinking time before it writes.
    if (e.reasoning) body.reasoning_effort = 'low';

    const url = ENDPOINT[e.provider]();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${Deno.env.get(KEY[e.provider])}`,
    };
    if (e.provider === 'openrouter') headers['X-Title'] = 'Ask a Philosopher';

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000) }); // a hung free model must not hold the reply: move on after 12 s
        if (res.status === 429) {
          coolingUntil.set(id, Date.now() + retryAfterMs(res));
          lastError = `${id} rate limited`;
          break; // next engine
        }
        if (res.status === 400 && attempt === 0 && (body.response_format || body.reasoning_effort)) {
          // This model rejected an optional parameter: try once more with plain text output.
          delete body.response_format;
          delete body.reasoning_effort;
          continue;
        }
        if (!res.ok) {
          lastError = `${id} ${res.status} ${(await res.text()).slice(0, 200)}`;
          if (res.status >= 500) coolingUntil.set(id, Date.now() + 30_000);
          // Cloudflare answers with an error (not 429) once the day's free neurons are used up: rest it a while.
          else if (e.provider === 'cloudflare') coolingUntil.set(id, Date.now() + 10 * 60_000);
          break;
        }
        const data = await res.json();
        const text: string = data?.choices?.[0]?.message?.content ?? '';
        if (!text.trim()) {
          lastError = `${id} empty reply`;
          break;
        }
        return { text, model: id };
      } catch (err) {
        lastError = `${id} ${(err as Error).message}`;
        break; // timeout or network: next engine
      }
    }
  }
  throw new AllBusyError(lastError);
}

/** Model-internal markers that must never reach a person: <|channel|>, <|message|>, <think>…</think>. */
const stripInternals = (t: string) =>
  t
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/<\|[a-z_]+\|>(?:analysis|commentary|final)?/gi, ' ')
    .trim();

/** A reply that is plainly not speech: leaked analysis fields or raw JSON. Never shown; another engine is tried. */
export function looksBroken(reply: string): boolean {
  return !reply.trim() || /"(?:user_argument|my_previous_claim|objection|verdict|already_used|analysis)"\s*:/.test(reply) || /^\s*[{[]/.test(reply) || /<\|/.test(reply);
}

/**
 * Read the model's JSON even if it wrapped it in prose, ```fences``` or reasoning markers. If no
 * "reply" can be found, return an empty reply (the caller then tries another engine) — never the raw text,
 * which could be the model's private notes.
 */
export function parseReply(text: string): { reply: string; sources: unknown[]; followups: unknown[] } {
  text = stripInternals(text);
  const tryParse = (t: string) => {
    try {
      const o = JSON.parse(t);
      if (o && typeof o.reply === 'string') return o;
    } catch {
      /* not JSON */
    }
    return null;
  };
  const direct = tryParse(text.trim());
  if (direct) return direct;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const inner = tryParse(text.slice(start, end + 1));
    if (inner) return inner;
  }
  if (start >= 0) {
    // A cut-off or malformed object: take the "reply" string itself if it is there.
    const m = text.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (m) {
      try {
        return { reply: JSON.parse(`"${m[1]}"`), sources: [], followups: [] };
      } catch {
        /* fall through */
      }
    }
    return { reply: '', sources: [], followups: [] };
  }
  // Plain prose with no JSON at all (a model that ignored the format): usable, unless it is not speech.
  return { reply: looksBroken(text) ? '' : text, sources: [], followups: [] };
}

/** Open models drift into chatbot formatting; philosophers speak in plain prose. */
export function cleanSpeech(t: string): string {
  return t
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|[.,;:!?]|$)/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    // The model sometimes points at its prompt ("(source 1)", "[0]"): the app shows sources itself.
    .replace(/\s*\((?:see\s+)?(?:source|passage)s?\s*\d+(?:\s*(?:,|and|&)\s*\d+)*\)/gi, '')
    .replace(/\s*\[\d+\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
