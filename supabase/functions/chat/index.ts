// Supabase Edge Function: a philosopher's reply, grounded in their own texts.
// Live engine since 8 Dec 2026: the former test function chat-next (owner's pick), plus the Premium check.
// The 30 Nov "classic" engine is in git history (commit b416598).
//
// Flow: check the user's session → enforce the free daily limit → search the philosopher's passages
// (by meaning, then keyword) → ONE call to a free open model (Groq, Cloudflare, then OpenRouter) with
// persona + doctrine + passages (8 Dec: no private "analysis" object any more; it leaked and was slow)
// → quick code checks (reuse, third person,
// coaching ending), rewrite once only if one fails → verify quotations word for word and keep only
// passages that match what was said (rule 4).
// (7 Dec: a separate ledger call and a grader call per reply were tried and dropped — too slow.
// The grader still exists for the stress test: judge.ts, tools/reasoning-stress-test.mjs.)
//
// Secrets (set in Supabase, never in the app): GROQ_API_KEY and/or OPENROUTER_API_KEY.
// Provided automatically by Supabase: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { evaluate, relevantSources, type Verdict } from './checks.ts';
import { judge } from './judge.ts';
import { AllBusyError, cleanSpeech, complete, looksBroken, parseReply, type ChatTurn } from './llm.ts';
import { checkSources, ownVoice, passageBlock, searchPassages, sourceLabel } from './passages.ts';
import { MODE_RULES, PERSONAS, personaBlock } from './personas.ts';
import { isPremium, needsPremium } from './premium.ts';
import { runTask, taskUsage } from './tasks.ts';

// Free plan limits per person per day (developer-handoff.md §8). Premium raises these once billing exists.
// Owner, 8 Dec 2026: one Mentor OR one Debate a day (they share the 'session' allowance), plus 1 Symposium.
const LIMITS: Record<string, number> = { chat: 10, explain: 5, session: 1, group: 10, symposium: 1 };
/** Mentor (socratic) and Debate share one daily allowance. */
const allowance = (kind: string) => (kind === 'socratic' || kind === 'debate' ? 'session' : kind);
// Daily limits are OFF for now (owner's decision, 1 Dec 2026). Set the Supabase secret LIMITS_ON=true to turn them back on.
// Usage is still counted, so the numbers are there when Premium arrives.
const LIMITS_ON = Deno.env.get('LIMITS_ON') === 'true';
const limitFor = (kind: string, premium: boolean) => (LIMITS_ON && !premium ? LIMITS[kind] : 1_000_000);

// Keep each request small: the free plans count tokens per minute and per day. 16 turns (8 exchanges)
// keeps an argument's thread: what was claimed, what was challenged, what is still open.
const HISTORY = 24;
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
  // 8 Dec 2026: the private "analysis" object was removed. Free backup models sometimes leaked it into
  // the message, and it made every reply slower. The model's own built-in reasoning does that work.
  required: ['reply', 'sources', 'followups'],
  properties: {
    reply: { type: 'string' },
    sources: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'kind', 'quote', 'support', 'passage_index'],
        properties: {
          label: { type: 'string' },
          kind: { type: 'string', enum: ['quotation', 'teaching', 'interpretation', 'uncertain'] },
          quote: { type: 'string' },
          support: { type: 'string' },
          passage_index: { type: 'integer' },
        },
      },
    },
    followups: { type: 'array', items: { type: 'string' } },
  },
};

// Spelled out in the prompt too, because not every free model can be forced to follow a schema.
const FORMAT_RULES = `ANSWER FORMAT: reply with ONE JSON object and nothing else — no notes, no thinking, no text before or after it.
{"reply": "<what you say, in character, plain spoken prose. Answer from your own mind and outlook even when you never addressed the question: no disclaimers ("I never wrote on this", "I left no doctrine"); the app labels interpretation itself. Just never claim you wrote or said something you did not, and never invent events. Never restate the claim they are challenging as if repeating it answered them.>",
 "sources": [{"label": "<book and section, e.g. Meditations IV.17>", "kind": "quotation|teaching|interpretation|uncertain", "quote": "<exact words copied from a SOURCE PASSAGE when kind is quotation, else empty>", "support": "<for teaching: the sentence of that passage it rests on, copied exactly; else empty>", "passage_index": <number of the SOURCE PASSAGE used, or -1>}],
 "followups": ["<short question the user might ask next>", "<another>"]}
Use 0–3 sources, only ones that really bear on what you said. No markdown anywhere.`;

/**
 * Backup models sometimes stop mid-sentence or slip a stray character from another script into an
 * English reply (qwen, 7 Dec 2026: "…activity of the soul,习"). Remove stray CJK characters from a
 * mostly-Latin reply, and cut an unfinished last sentence back to the last complete one.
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
        const { data: n } = await admin.rpc('bump_usage', { p_user: user.id, p_kind: allowance(usage.kind), p_limit: limitFor(allowance(usage.kind), premium) });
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

    const { philosopherId, mode = 'chat', messages = [], context, group, about } = body;
    const persona = PERSONAS[philosopherId];
    if (!persona) return json({ error: 'This philosopher isn’t available yet.' }, 400);
    if (!Array.isArray(messages) || messages.length === 0) return json({ error: 'No message.' }, 400);

    // Daily limits: chat messages; explanations (Ask + Explain); one Socratic / debate session.
    const kind = mode === 'ask' || mode === 'explain' ? 'explain' : mode === 'mentor' ? 'socratic' : mode === 'debate' ? 'debate' : mode === 'group' ? 'group' : 'chat';
    const userTurns = messages.filter((m: { role: string }) => m.role === 'user').length;
    // Chat, explanations and group replies count per message; Socratic and debate count per session.
    const counts = kind === 'chat' || kind === 'explain' || kind === 'group' || userTurns === 1;
    if (counts) {
      const { data: n } = await admin.rpc('bump_usage', { p_user: user.id, p_kind: allowance(kind), p_limit: limitFor(allowance(kind), premium) });
      if (n === -1) return json({ error: 'limit' }, 429);
    }

    const last = String(messages[messages.length - 1].content ?? '').slice(0, 2000);
    const history = messages.slice(-HISTORY).map((m: { role: string; content: string }) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: String(m.content ?? ''),
    }));
    const earlierReplies = history.filter((m) => m.role === 'assistant').map((m) => m.content);

    // Search by what the conversation is about, not only the latest line: a short reply or a challenge
    // ("but that contradicts what you said") carries little meaning on its own.
    const userLines = history.filter((m) => m.role === 'user').map((m) => m.content);
    const earlier = userLines.length > 1 && (last.match(/\S+/g) ?? []).length < 14 ? userLines[userLines.length - 2].slice(0, 400) : '';
    const query = [earlier, last, context?.text ? String(context.text).slice(0, 300) : ''].filter(Boolean).join(' ');
    const passages = await searchPassages(admin, philosopherId, query);
    const sourceBlock = passageBlock(passages);

    // Stable prefix first (persona: same bytes every time, so providers can cache it), then this request's details.
    const situation = [
      userName ? `The person talking with you is called ${userName}.` : '',
      MODE_RULES[mode] ?? MODE_RULES.chat,
      group?.members ? `In this group: ${group.members.join(', ')}.${group.brief ? ' Keep it to 1-3 sentences.' : ''}` : '',
      typeof about === 'string' && about.trim() ? `They opened this conversation from your book "${about.trim().slice(0, 120)}".` : '',
      context?.text ? `PASSAGE THE USER IS READING:\n${String(context.text).slice(0, 2500)}` : '',
      userTurns > 1
        ? 'This conversation is under way: remember everything said above, as a person would. Build on it instead of starting over. When it helps, refer back naturally to what they told you earlier or to what you said before ("You said earlier that…", "As I told you a moment ago…"), and connect it to what they say now. If they challenge something you said, answer that challenge itself with a new reason, a distinction, a concession, or an honest "I have not settled this" — never by repeating your earlier words or images.'
        : '',
      `SOURCE PASSAGES:\n${sourceBlock}`,
      FORMAT_RULES,
      // Last in the prompt on purpose: open models follow what they read last most closely.
      `Now answer as ${persona.name}: reach YOUR conclusion from YOUR doctrine, even if another thinker — or today's common sense — would conclude the opposite; reject their premise if you would. In your own voice. Not "my friend" unless that is your habit; no image or phrase you already used earlier in this conversation; no catchphrases; no motivational ending, no "So…" or "Thus…" summary; end when the thought ends.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const turns: ChatTurn[] = [
      { role: 'system', content: personaBlock(persona) },
      { role: 'system', content: situation },
      ...history.map((m) => ({ ...m, content: m.content.slice(0, TURN_CHARS) })),
    ];

    // A reply that comes back unreadable (leaked notes, raw JSON) is never shown: the next engine is asked.
    const write = async (t: ChatTurn[]) => {
      const skip: string[] = [];
      for (let i = 0; ; i++) {
        const raw = await complete(t, SCHEMA, mode === 'group' ? 450 : 750, { skip });
        const parsed = parseReply(raw.text);
        const reply = tidyEnding(mode === 'explain' ? parsed.reply.trim() : cleanSpeech(parsed.reply));
        if (!looksBroken(reply) || i === 2) return { raw, parsed, reply: looksBroken(reply) ? '' : reply };
        console.warn('unreadable reply from', raw.model);
        skip.push(raw.model);
      }
    };

    let out: Awaited<ReturnType<typeof write>>;
    let verdict: Verdict | null = null;
    let firstAttempt: { reply: string; verdict: Verdict } | null = null;
    try {
      out = await write(turns);
      // Quick code checks (no model call); one rewrite only if one fails.
      if (mode === 'chat' || mode === 'debate' || mode === 'ask') {
        verdict = evaluate({ reply: out.reply, philosopherId, name: persona.name, mode, earlierReplies });
        if (!verdict.ok) {
          firstAttempt = { reply: out.reply, verdict };
          const retry = [
            ...turns,
            { role: 'assistant' as const, content: out.raw.text },
            {
              role: 'user' as const,
              content: `[Not from the user — an examiner's note before your reply is shown.] Rewrite your reply. Problems: ${verdict.problems.join(' ')} Do not defend the challenged premise by repeating it. Choose honestly: give a reason your doctrine has NOT yet offered, draw a distinction that limits your claim, concede what they got right, or say the question is unresolved in your thought. Mark legends and disputed stories as such. You are still ${persona.name} speaking: first person, your own voice — never "${persona.name} holds…" or "he". Answer in the same JSON format.`,
            },
          ];
          try {
            const second = await write(retry);
            if (second.reply) {
              out = second;
              verdict = evaluate({ reply: out.reply, philosopherId, name: persona.name, mode, earlierReplies });
            }
          } catch (e) {
            if (!(e instanceof AllBusyError)) throw e; // busy on the rewrite: send the first reply
          }
        }
      }
    } catch (e) {
      if (e instanceof AllBusyError) {
        console.warn('all engines busy:', e.message);
        return json({ error: 'busy' }, 503);
      }
      throw e;
    }
    const { raw, parsed, reply } = out;
    if (!reply) return json({ error: 'busy' }, 503);

    // Rule 4: a quotation must match the passage word for word, or it is downgraded; and a cited
    // passage must be close to what the reply actually says, not merely to the topic.
    const checked = checkSources(parsed.sources, passages, persona.name);
    let { kept: sources, scores: sourceScores } = await relevantSources(admin, reply, checked);
    // The model cited nothing usable, but a passage we found clearly backs what was said: show it, as
    // documented teaching (the owner wants every real answer backed by the texts where possible).
    if (!sources.length && passages.length && mode !== 'explain' && userTurns > 0) {
      const candidates = passages.filter((p) => ownVoice(p.book_id)).map((p) => ({ label: sourceLabel(p), kind: 'teaching', bookId: p.book_id, paragraph: p.paragraph, unsupported: true }));
      const fallback = await relevantSources(admin, reply, candidates);
      const best = fallback.kept.map((c) => ({ c, s: fallback.scores[candidates.indexOf(c)] })).sort((a, b) => b.s - a.s)[0];
      if (best) {
        sources = [best.c];
        sourceScores = [best.s];
      }
    }
    // The app does not need the internal flag.
    sources = sources.map(({ unsupported: _u, ...rest }) => rest);

    const followups = (Array.isArray(parsed.followups) ? parsed.followups : []).map((f) => String(f).slice(0, 120)).filter(Boolean).slice(0, 2);

    // Test copy only: `debug: true` also returns the checks and the passages.
    const debug = body.debug
      ? {
          passages: passages.map((p) => `${p.title}${p.section ? `, ${p.section}` : ''}`),
          verdict,
          rewritten: firstAttempt,
          sourceScores,
        }
      : undefined;
    const judged = body.debug && body.judge ? await judge({ name: persona.name, history, reply }) : undefined;
    return json({ reply, sources, followups, engine: raw.model, debug, judged });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong.' }, 500);
  }
});
