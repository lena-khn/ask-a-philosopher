// Supabase Edge Function "chat" — live since 7 Dec 2026 with the 30 Nov 2026 persona prompts (the
// owner's pick, rebuilt from the build-session log and tested as "chat-classic"). Changes on top of
// 30 Nov: the owner's "never mention AI" rule, the five thinkers added on 3 Dec, meaning-based passage
// search and source checks, clean source labels, and Mentor guiding in each thinker's own way.
//
// Supabase Edge Function: a philosopher's reply, grounded in their own texts.
//
// Flow: check the user's session → enforce the free daily limit → search the philosopher's
// passages (Postgres full-text search) → ask a free open model (Groq, then OpenRouter) with the
// persona + passages → verify every "quotation" word for word against the passages (rule 4)
// → return reply + labelled sources.
//
// Secrets (set in Supabase, never in the app): GROQ_API_KEY and/or OPENROUTER_API_KEY.
// Provided automatically by Supabase: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { AllBusyError, cleanSpeech, complete, parseReply, type ChatTurn } from './llm.ts';
import { relevantSources } from './checks.ts';
import { checkSources, ownVoice, passageBlock, searchPassages, sourceLabel } from './passages.ts';
import { MODE_RULES, PERSONAS, personaBlock } from './personas.ts';
import { runTask, taskUsage } from './tasks.ts';
import { isPremium, needsPremium } from './premium.ts';

// Free plan limits per person per day (developer-handoff.md §8). Premium raises these once billing exists.
const LIMITS: Record<string, number> = { chat: 10, explain: 5, socratic: 1, debate: 1, group: 10, symposium: 1 };
// Daily limits are OFF for now (owner's decision, 1 Dec 2026). Set the Supabase secret LIMITS_ON=true to turn them back on.
// Usage is still counted, so the numbers are there when Premium arrives.
const LIMITS_ON = Deno.env.get('LIMITS_ON') === 'true';
const limitFor = (kind: string, premium: boolean) => (LIMITS_ON && !premium ? LIMITS[kind] : 1_000_000);

// Keep each request small: the free plans count tokens per minute and per day.
const HISTORY = 10;
const TURN_CHARS = 1200;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'sources', 'followups'],
  properties: {
    reply: { type: 'string' },
    sources: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'kind', 'quote', 'passage_index'],
        properties: {
          label: { type: 'string' },
          kind: { type: 'string', enum: ['quotation', 'teaching', 'interpretation', 'uncertain'] },
          quote: { type: 'string' },
          passage_index: { type: 'integer' },
        },
      },
    },
    followups: { type: 'array', items: { type: 'string' } },
  },
};

// Spelled out in the prompt too, because not every free model can be forced to follow a schema.
const FORMAT_RULES = `ANSWER FORMAT: reply with ONE JSON object and nothing else:
{"reply": "<what you say, in character, plain spoken prose>",
 "sources": [{"label": "<book and section, e.g. Meditations IV.17>", "kind": "quotation|teaching|interpretation|uncertain", "quote": "<exact words copied from a SOURCE PASSAGE when kind is quotation, else empty>", "passage_index": <number of the SOURCE PASSAGE used, or -1>}],
 "followups": ["<short question the user might ask next>", "<another>"]}
Use 0–3 sources. No markdown anywhere.`;

/**
 * Backup models sometimes stop mid-sentence or slip a stray character from another script into an
 * English reply. Remove stray CJK characters from a mostly-Latin reply, and cut an unfinished last
 * sentence back to the last complete one.
 */
function tidyEnding(t: string): string {
  let s = t;
  const letters = s.match(/\p{L}/gu) ?? [];
  const latin = letters.filter((c) => /\p{Script=Latin}/u.test(c)).length;
  if (letters.length && latin / letters.length > 0.9) s = s.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu, '').replace(/[ ,;:]+$/, '');
  if (!/[.!?…"”’)]\s*$/.test(s)) {
    const end = Math.max(s.lastIndexOf('. '), s.lastIndexOf('? '), s.lastIndexOf('! '), s.lastIndexOf('." '), s.lastIndexOf('.” '));
    if (end > s.length * 0.5) s = s.slice(0, end + 1);
  }
  return s.trim();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const authHeader = req.headers.get('Authorization') ?? '';
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
    const { data: userData } = await userClient.auth.getUser();
    const user = userData.user;
    if (!user) return json({ error: 'Please log in.' }, 401);

    const body = await req.json();
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Free plan: only the 10 free philosophers and the daily limits; Premium removes both (premium.ts).
    const premium = await isPremium(admin, user.id);
    if (await needsPremium(admin, premium, body)) return json({ error: 'premium' }, 402);

    // Only the first name is shared with the AI provider, never the email or account id.
    const { data: prof } = await admin.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
    const userName = String(prof?.display_name ?? '').trim().split(/\s+/)[0].slice(0, 30);

    // Structured tasks: Mentor sessions, Debate me, the Symposium and their summaries.
    if (typeof body.task === 'string') {
      const usage = taskUsage(body.task, body);
      if (!usage) return json({ error: 'Unknown task.' }, 400);
      if (usage.counts) {
        const { data: n } = await admin.rpc('bump_usage', { p_user: user.id, p_kind: usage.kind, p_limit: limitFor(usage.kind, premium) });
        if (n === -1) return json({ error: 'limit' }, 429);
      }
      try {
        const r = await runTask(body.task, body, { admin, userName });
        return json(r.body, r.status);
      } catch (e) {
        if (e instanceof AllBusyError) {
          console.warn('all engines busy:', e.message);
          return json({ error: 'busy' }, 503);
        }
        throw e;
      }
    }

    const { philosopherId, mode = 'chat', messages = [], context, group } = body;
    const persona = PERSONAS[philosopherId];
    if (!persona) return json({ error: 'This philosopher isn’t available yet.' }, 400);
    if (!Array.isArray(messages) || messages.length === 0) return json({ error: 'No message.' }, 400);

    // Daily limits: chat messages; explanations (Ask + Explain); one Socratic / debate session.
    const kind = mode === 'ask' || mode === 'explain' ? 'explain' : mode === 'mentor' ? 'socratic' : mode === 'debate' ? 'debate' : mode === 'group' ? 'group' : 'chat';
    const userTurns = messages.filter((m: { role: string }) => m.role === 'user').length;
    // Chat, explanations and group replies count per message; Socratic and debate count per session.
    const counts = kind === 'chat' || kind === 'explain' || kind === 'group' || userTurns === 1;
    if (counts) {
      const { data: n } = await admin.rpc('bump_usage', { p_user: user.id, p_kind: kind, p_limit: limitFor(kind, premium) });
      if (n === -1) return json({ error: 'limit' }, 429);
    }

    const last = String(messages[messages.length - 1].content ?? '').slice(0, 2000);
    // Reader: `context.text` is exactly what they selected; `context.around` (newer app versions) is the
    // whole paragraph it comes from, so the selection can be read and explained in its context.
    const selected = context?.text ? String(context.text).slice(0, 2500) : '';
    const around = typeof context?.around === 'string' ? context.around.slice(0, 3000) : '';
    const readerBlock = !selected
      ? ''
      : around && around.trim() !== selected.trim()
        ? `THE TEXT THEY SELECTED:\n${selected}\n\nTHE PARAGRAPH IT COMES FROM:\n${around}`
        : `THE PASSAGE THEY SELECTED:\n${selected}`;
    // Explain works from the selection alone: no book search (faster, and no drift to other passages).
    const passages = mode === 'explain' ? [] : await searchPassages(admin, philosopherId, `${last} ${selected.slice(0, 300)}`);
    const sourceBlock = passageBlock(passages);

    // Stable prefix first (persona: same bytes every time, so providers can cache it), then this request's details.
    const situation = [
      userName ? `The person talking with you is called ${userName}.` : '',
      MODE_RULES[mode] ?? MODE_RULES.chat,
      group?.members ? `In this group: ${group.members.join(', ')}.${group.brief ? ' Keep it to 1-3 sentences.' : ''}` : '',
      readerBlock,
      mode === 'explain' ? '' : `SOURCE PASSAGES (other parts of your works; use them only if they help):\n${sourceBlock}`,
      FORMAT_RULES,
      mode === 'ask' ? 'First say plainly what the passage they selected says and means; then answer their question from it.' : '',
      `Stay ${persona.name} — your own voice, temperament and beliefs, never a generic assistant.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const turns: ChatTurn[] = [
      { role: 'system', content: personaBlock(persona) },
      { role: 'system', content: situation },
      ...messages.slice(-HISTORY).map((m: { role: string; content: string }) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: String(m.content).slice(0, TURN_CHARS),
      })),
    ];

    let raw: { text: string; model: string };
    try {
      raw = await complete(turns, SCHEMA, mode === 'group' ? 500 : 900);
    } catch (e) {
      if (e instanceof AllBusyError) {
        console.warn('all engines busy:', e.message);
        return json({ error: 'busy' }, 503);
      }
      throw e;
    }
    const parsed = parseReply(raw.text);

    // Rule 4: a quotation must match the passage word for word, or it is downgraded.
    // Sources: keep a cited passage only if it matches what the reply says; if none was cited but a
    // found passage clearly backs the reply, show it (chat-next fixes, 7 Dec 2026).
    let { kept: sources } = await relevantSources(admin, cleanSpeech(parsed.reply), checkSources(parsed.sources, passages, persona.name));
    if (!sources.length && passages.length && mode !== 'explain') {
      const candidates = passages.filter((p) => ownVoice(p.book_id)).map((p) => ({ label: sourceLabel(p), kind: 'teaching', bookId: p.book_id, paragraph: p.paragraph, unsupported: true }));
      const fb = await relevantSources(admin, cleanSpeech(parsed.reply), candidates);
      const best = fb.kept.map((c) => ({ c, s: fb.scores[candidates.indexOf(c)] })).sort((a, b) => b.s - a.s)[0];
      if (best) sources = [best.c];
    }
    sources = sources.map(({ unsupported: _u, ...rest }) => rest);
    // Asking about a passage: the passage itself is the first source, so the answer is tied to it.
    if (mode === 'ask' && selected && typeof context?.bookId === 'string') {
      const { data: book } = await admin.from('books').select('title').eq('id', context.bookId).maybeSingle();
      const title = book?.title ? sourceLabel({ title: String(book.title), section: null }) : 'The passage you selected';
      const quote = selected.length > 400 ? `${selected.slice(0, 397).replace(/\s+\S*$/, '')}…` : selected;
      sources = [{ label: title, kind: 'quotation', text: quote, bookId: context.bookId, paragraph: Number(context.paragraph) }, ...sources.filter((x) => !(x.bookId === context.bookId && x.paragraph === Number(context.paragraph)))].slice(0, 3);
    }

    const followups = (Array.isArray(parsed.followups) ? parsed.followups : []).map((f) => String(f).slice(0, 120)).filter(Boolean).slice(0, 2);
    const reply = tidyEnding(mode === 'explain' ? parsed.reply.trim() : cleanSpeech(parsed.reply));
    if (!reply) return json({ error: 'busy' }, 503);

    return json({ reply, sources, followups, engine: raw.model });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong.' }, 500);
  }
});
