// Free open-model engines for philosopher replies.
//
// Order of preference (each has its own free daily quota, so together they go further):
//   1. Groq   — openai/gpt-oss-120b, qwen/qwen3.8-27b, openai/gpt-oss-20b (very fast; no data kept by default)
//   2. OpenRouter free models — Gemma 4 31B, Nemotron 3 Ultra, then OpenRouter's own free router
// A model that answers 429 (rate limited) is skipped until its retry-after time passes.
//
// Secrets (set in Supabase → Edge Functions → Secrets, never in the app):
//   GROQ_API_KEY, OPENROUTER_API_KEY (either one is enough; both = more free replies per day)
// Optional overrides (comma-separated model IDs): GROQ_MODELS, OPENROUTER_MODELS
//
// Free limits checked on 28 Nov 2026 (they change — see ai-replies.md):
//   Groq free plan, per model: 30 requests/min, 1,000 requests/day, 8,000 tokens/min, 200,000 tokens/day.
//   OpenRouter :free models: 20 requests/min; 50 requests/day (1,000/day once $10 of credit was ever bought).

export type ChatTurn = { role: 'system' | 'user' | 'assistant'; content: string };
type Format = 'schema' | 'json' | 'none';
type Engine = { provider: 'groq' | 'openrouter'; model: string; format: Format; reasoning?: boolean };

const DEFAULT_GROQ = ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
const DEFAULT_OPENROUTER = ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'];

// What each model supports, so we only send parameters it accepts.
const FORMAT: Record<string, Format> = {
  'openai/gpt-oss-120b': 'schema',
  'openai/gpt-oss-20b': 'schema',
  'qwen/qwen3.8-27b': 'schema',
  'google/gemma-4-31b-it:free': 'json',
  'google/gemma-4-26b-a4b-it:free': 'json',
  'openrouter/free': 'json',
};

const list = (env: string, fallback: string[]) =>
  (Deno.env.get(env) ?? '').split(',').map((s) => s.trim()).filter(Boolean).length
    ? (Deno.env.get(env) as string).split(',').map((s) => s.trim()).filter(Boolean)
    : fallback;

export function engines(): Engine[] {
  const out: Engine[] = [];
  if (Deno.env.get('GROQ_API_KEY')) {
    for (const model of list('GROQ_MODELS', DEFAULT_GROQ)) out.push({ provider: 'groq', model, format: FORMAT[model] ?? 'json', reasoning: model.startsWith('openai/gpt-oss') });
  }
  if (Deno.env.get('OPENROUTER_API_KEY')) {
    for (const model of list('OPENROUTER_MODELS', DEFAULT_OPENROUTER)) out.push({ provider: 'openrouter', model, format: FORMAT[model] ?? 'none' });
  }
  return out;
}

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
export async function complete(messages: ChatTurn[], schema: Record<string, unknown>, maxTokens = 900, temperature = 0.8, effort: 'low' | 'medium' = 'low'): Promise<{ text: string; model: string }> {
  const all = engines();
  if (!all.length) throw new Error('No AI key set: add GROQ_API_KEY or OPENROUTER_API_KEY as a Supabase secret.');
  let lastError = 'no engine answered';

  for (const e of all) {
    const id = `${e.provider}:${e.model}`;
    if ((coolingUntil.get(id) ?? 0) > Date.now()) continue;

    const body: Record<string, unknown> = { model: e.model, messages, max_tokens: maxTokens, temperature };
    if (e.format === 'schema') body.response_format = { type: 'json_schema', json_schema: { name: 'reply', strict: true, schema } };
    if (e.format === 'json') body.response_format = { type: 'json_object' };
    if (e.reasoning) body.reasoning_effort = effort; // 'low' unless the voice matters: keep "thinking" short: faster, and fewer tokens against the free quota

    if (e.model.startsWith('qwen/')) body.reasoning_effort = 'none'; // talk, don't think aloud

    const url = e.provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${Deno.env.get(e.provider === 'groq' ? 'GROQ_API_KEY' : 'OPENROUTER_API_KEY')}`,
    };
    if (e.provider === 'openrouter') headers['X-Title'] = 'Ask a Philosopher';

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(25_000) });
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

/** Read the model's JSON even if it wrapped it in prose or ```fences```; fall back to plain text. */
export function parseReply(text: string): { reply: string; sources: unknown[]; followups: unknown[]; memory: number } {
  const tryParse = (t: string) => {
    try {
      const o = JSON.parse(t);
      if (o && typeof o.reply === 'string') return o;
    } catch {
      /* not JSON */
    }
    return null;
  };
  // The suggestions are called "user_could_say" in the prompt, so the model writes them from the person's side.
  const shape = (o: Record<string, unknown>) => {
    const next = o.user_could_say ?? o.followups;
    return { reply: o.reply as string, sources: Array.isArray(o.sources) ? o.sources : [], followups: Array.isArray(next) ? next : [], memory: Number(o.memory_used) || 0 };
  };
  const direct = tryParse(text.trim());
  if (direct) return shape(direct);
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const inner = tryParse(text.slice(start, end + 1));
    if (inner) return shape(inner);
  }
  // Cut off before the closing brace: keep what was said, up to the last full sentence.
  const cut = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(text);
  if (cut) {
    let said = cut[1];
    try {
      said = JSON.parse(`"${cut[1].replace(/\\$/, '')}"`);
    } catch {
      /* keep the raw text */
    }
    const closed = text.charAt(cut.index + cut[0].length) === '"';
    const end = Math.max(said.lastIndexOf('.'), said.lastIndexOf('?'), said.lastIndexOf('!'));
    return { reply: closed || end < 20 ? said : said.slice(0, end + 1), sources: [], followups: [], memory: 0 };
  }
  // Never show raw JSON to a person.
  return { reply: /^\s*[{[]/.test(text) ? '' : text, sources: [], followups: [], memory: 0 };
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
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
