// Supabase Edge Function: a philosopher's reply, grounded in their own texts.
//
// Flow: check the user's session → enforce the free daily limit → search the philosopher's
// passages (Postgres full-text search) → ask a free open model (Groq, then OpenRouter) with the
// persona + passages → verify every "quotation" word for word against the passages (rule 4)
// → return reply + labelled sources.
//
// Secrets (set in Supabase, never in the app): GROQ_API_KEY and/or OPENROUTER_API_KEY.
// Provided automatically by Supabase: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
import { MEMORIES } from './memories.ts';
import { asksAboutLife, asksAboutYou, asksIdea, honest, onRecord, overlap } from './honest.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

import { AllBusyError, cleanSpeech, complete, parseReply, type ChatTurn } from './llm.ts';
import { chapterAbout, checkSources, drawnOn, passageBlock, searchPassages } from './passages.ts';
import { MODE_RULES, PERSONAS, dropCitations, personaBlock } from './personas.ts';
import { runTask, taskUsage } from './tasks.ts';

// Free plan limits per person per day (developer-handoff.md §8). Premium raises these once billing exists.
const LIMITS: Record<string, number> = { chat: 10, explain: 5, socratic: 1, debate: 1, group: 10, symposium: 1 };
// Daily limits are OFF for now (owner's decision, 1 Dec 2026). Set the Supabase secret LIMITS_ON=true to turn them back on.
// Usage is still counted, so the numbers are there when Premium arrives.
const LIMITS_ON = Deno.env.get('LIMITS_ON') === 'true';
const limitFor = (kind: string) => (LIMITS_ON ? LIMITS[kind] : 1_000_000);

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
  required: ['noticed', 'memory_used', 'reply', 'sources', 'user_could_say'],
  properties: {
    noticed: { type: 'string' },
    memory_used: { type: 'integer' },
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
    user_could_say: { type: 'array', items: { type: 'string' } },
  },
};

const SAY = '"reply": "<what you say, in character, plain spoken prose, starting from what you noticed>"';
const SAY_IDEA = '"reply": "<your explanation in character, 3 to 5 full sentences, 45 to 90 words: what the idea is, why it matters, then a concrete everyday example spoken to them>"';

// Spelled out in the prompt too, because not every free model can be forced to follow a schema.
const FORMAT_RULES = `ANSWER FORMAT: reply with ONE JSON object and nothing else:
{"noticed": "<private, never shown: the most human or telling detail in their last message, in their words, and your honest gut reaction to it>",
 "memory_used": <number of the one SMALL TRUE THING you tell in this reply, or 0 for none; 0 most of the time>,
 ${SAY},
 "sources": [{"label": "<book and section, e.g. Meditations IV.17>", "kind": "quotation|teaching|interpretation|uncertain", "quote": "<exact words copied from a SOURCE PASSAGE when kind is quotation, else empty>", "passage_index": <number of the SOURCE PASSAGE used, or -1>}],
 "user_could_say": ["<a line THEY could tap to send YOU next: an answer to what you just asked, or a question to you about your life or view; from their side, under 9 words>", "<a different one>"]}
In "user_could_say" the speaker is the person and "you" means the philosopher. Right: "I haven't told anyone yet", "Were you ever this scared?". Wrong: "What are you afraid of losing?" (that is your question to them).
Use 0–3 sources. No markdown anywhere.`;

const lastWord = (name: string) => `Now answer as ${name}, the way a blunt, warm, curious person talks to someone sitting beside them.
Their last message: pick its most concrete detail and start there, plainly. No image or comparison ("loom", "wall", "path", "chain", "feels like a…"), no summing up their feelings ("I hear the fear", "I see that…"), no general truths, no either/or question.
"my sister stopped talking to me" — BAD: "Silence between sisters can feel like a wall. What might help you bridge it?" GOOD: "Just like that? What was the last thing she said to you?"
"i failed the exam again" — BAD: "I hear your disappointment. What could this teach you?" GOOD: "Again! Same part that sank you last time, or did they find a new way?"
"i think im in love with my friend" — BAD: "Love asks us for courage. What do you risk, and what do you gain?" GOOD: "Ha, and how long have you been pretending otherwise? Do they know?"
About yourself: with memory_used 0, say nothing at all about your own past or what you once felt or did; talk about them. With a number, tell that one thing plainly and exactly, adding nothing. If they ask about your life, pick the number that answers it. Never repeat their sentence back to them, not even as a way into a question.
"my boss gave my project to someone else" — BAD: "Your boss gave your project away—what reason was given, and how did you respond?" GOOD: "That's yours! Did they even tell you to your face?"
If they ask about ideas or your books, answer that properly and concretely instead.
Then the JSON.`;

/** When they ask about the philosopher's own life: only the record, told like a person. */
const lifeWord = (name: string) => `They asked about ${name}'s own life, or yours and theirs together. Answer that question first, in 2–4 short spoken sentences (25–60 words).
Use only facts from YOUR LIFE and SMALL TRUE THINGS YOU REMEMBER; give the number of the one you tell in memory_used. Take nothing about your life from the SOURCE PASSAGES, and add no figures, scenes, feelings or denials that are not written there. If the record does not answer, say so plainly ("I left no word about that") and tell the nearest true thing. Then you may turn back to them with one short question about what they told you.
Then the JSON.`;

/** When they ask what an idea means, a question back is not an answer: explain it. */
const explainWord = (name: string) => `They asked ${name} something to be explained. Answer it first and properly, in 45–90 words: what it is, why it matters, and one concrete example from ordinary life. Use a SOURCE PASSAGE only if it is about this idea, not merely the same word. Start with the answer itself, never by repeating their question. If they told you something about their own life earlier, use that as the example. Speak TO them ("you", "take your own…"), never like an essay or an encyclopedia.
"what is stoicism?" — BAD: "Stoicism teaches virtue and acceptance, enabling people to live with dignity and peace." GOOD: "Mostly it's sorting. Say your train is late: the train isn't yours to command, but the shouting at the clerk is. We spend our lives worrying over the first and excusing the second. Turn that around and very little can hurt you. What did you shout about last?" You may end with one short question, or none. One sentence is too little here: define it, then give the example, at least 45 words.
Do not tell anything that happened to you or name people you knew: memory_used is 0. List in "sources" the passages you drew on.
Then the JSON.`;

/** "Seneca: Well…" → "Well…" (models copy the transcript's name labels). */
const stripName = (name: string, t: string) => {
  const m = /^([\p{L} .'-]{2,40}):\s+/u.exec(t);
  return m && name.toLowerCase().includes(m[1].trim().toLowerCase()) ? t.slice(m[0].length) : t;
};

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

    // Only the first name is shared with the AI provider, never the email or account id.
    const { data: prof } = await admin.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
    const userName = String(prof?.display_name ?? '').trim().split(/\s+/)[0].slice(0, 30);

    // No answer, no charge: a try that failed must not use up someone's day.
    const refund = async (kind: string) => {
      const day = new Date().toISOString().slice(0, 10);
      const { data } = await admin.from('usage_daily').select('count').eq('user_id', user.id).eq('day', day).eq('kind', kind).maybeSingle();
      if (data && data.count > 0) await admin.from('usage_daily').update({ count: data.count - 1 }).eq('user_id', user.id).eq('day', day).eq('kind', kind);
    };

    // Structured tasks: Mentor sessions, Debate me, the Symposium and their summaries.
    if (typeof body.task === 'string') {
      const usage = taskUsage(body.task, body);
      if (!usage) return json({ error: 'Unknown task.' }, 400);
      if (usage.counts) {
        const { data: n } = await admin.rpc('bump_usage', { p_user: user.id, p_kind: usage.kind, p_limit: limitFor(usage.kind) });
        if (n === -1) return json({ error: 'limit' }, 429);
      }
      try {
        const r = await runTask(body.task, body, { admin, userName });
        return json(r.body, r.status);
      } catch (e) {
        if (e instanceof AllBusyError) {
          console.warn('all engines busy:', e.message);
          if (usage.counts) await refund(usage.kind);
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
      const { data: n } = await admin.rpc('bump_usage', { p_user: user.id, p_kind: kind, p_limit: limitFor(kind) });
      if (n === -1) return json({ error: 'limit' }, 429);
    }

    const last = String(messages[messages.length - 1].content ?? '').slice(0, 2000);
    // Small talk ("hi", "why?") needs no book passages; they only make the reply sound bookish.
    const smallTalk = (mode === 'chat' || mode === 'group') && !context?.text && last.split(/\s+/).length < 4 && !asksIdea(last);
    const explaining = (mode === 'chat' || mode === 'group') && !context?.text && !group?.brief && asksIdea(last) && !(asksAboutLife(last) && MEMORIES[philosopherId]);
    const found = smallTalk ? [] : await searchPassages(admin, philosopherId, `${last} ${context?.text ? String(context.text).slice(0, 300) : ''}`, mode === 'group' ? 2 : 3);
    const chapter = explaining ? await chapterAbout(admin, philosopherId, last) : [];
    const passages = [...chapter, ...found.filter((f) => !chapter.some((c) => c.book_id === f.book_id && c.paragraph === f.paragraph))].slice(0, Math.max(found.length, chapter.length + 1));
    const sourceBlock = passageBlock(passages);

    // Stable prefix first (persona: same bytes every time, so providers can cache it), then this request's details.
    const situation = [
      userName ? `The person talking with you is called ${userName}.` : '',
      MODE_RULES[mode] ?? MODE_RULES.chat,
      group?.members ? `In this group: ${group.members.join(', ')}.${group.brief ? ' Keep it to one or two short sentences.' : ''}` : '',
      typeof about === 'string' && about.trim() ? `They came to talk about this book: "${about.slice(0, 160)}". You may name it.` : '',
      context?.text ? `PASSAGE THE USER IS READING:\n${String(context.text).slice(0, 2500)}` : '',
      `SOURCE PASSAGES:\n${sourceBlock}`,
      explaining ? FORMAT_RULES.replace(SAY, SAY_IDEA) : FORMAT_RULES,
    ]
      .filter(Boolean)
      .join('\n\n');

    const turns: ChatTurn[] = [
      { role: 'system', content: personaBlock(persona, { talk: mode === 'chat' || mode === 'group' }) },
      { role: 'system', content: situation },
      ...messages.slice(-HISTORY).map((m: { role: string; content: string }) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: (m.role === 'assistant' ? dropCitations(philosopherId, String(m.content)) : String(m.content)).slice(0, TURN_CHARS),
      })),
      // Said last, because models follow best what they read last.
      ...(mode === 'explain' ? [] : [{ role: 'system' as const, content: (mode === 'chat' || mode === 'group') && asksAboutLife(last) && MEMORIES[philosopherId] ? lifeWord(persona.name) : explaining ? explainWord(persona.name) : lastWord(persona.name) }]),
    ];

    let raw: { text: string; model: string };
    try {
      raw = await complete(turns, SCHEMA, 900, mode === 'explain' ? 0.4 : 0.85, mode === 'explain' ? 'low' : 'medium');
    } catch (e) {
      if (e instanceof AllBusyError) {
        console.warn('all engines busy:', e.message);
        if (counts) await refund(kind);
        return json({ error: 'busy' }, 503);
      }
      throw e;
    }
    const parsed = parseReply(raw.text);

    // Rule 4: a quotation must match the passage word for word, or it is downgraded.
    const checked = checkSources(parsed.sources, passages, persona.name);
    // In conversation, a book is only shown when the reply really draws on it (not because the search found it).
    const sources = mode === 'chat' || mode === 'group' ? checked.filter(drawnOn(parsed.reply, passages)) : checked;

    const followups = (parsed.followups ?? []).map((f) => String(f).slice(0, 120)).filter(Boolean).slice(0, 2);
    let reply = mode === 'explain' ? parsed.reply.trim() : stripName(persona.name, dropCitations(philosopherId, cleanSpeech(parsed.reply)));
    if (mode === 'chat' || mode === 'group') {
      const told = MEMORIES[philosopherId]?.[parsed.memory - 1];
      // Nobody tells the same story twice in a row.
      const before = messages.filter((m: { role: string }) => m.role === 'assistant').map((m: { content: string }) => String(m.content));
      const again = !!told && !asksAboutLife(last) && before.some((b: string) => overlap(told, b) >= 2);
      const real = told && !again && overlap(told, reply) >= 2 ? told : undefined;
      if (explaining) reply = reply.replace(/,?\s*(just )?(like|as) when I\b[^.!?]*(?=[.!?])/gi, '');
      reply = honest(reply, explaining ? '' : last, !!real || asksAboutYou(last) || !MEMORIES[philosopherId]);
      if (MEMORIES[philosopherId] && asksAboutLife(last)) {
        reply = onRecord(reply, [persona.life, persona.mind, ...MEMORIES[philosopherId]].join(' ')) || 'I left no word about that. Why do you ask?';
      }
      if (real && !sources.length) {
        const where = /\(([^()]+)\)\s*$/.exec(real)?.[1];
        if (where) sources.push({ label: where.charAt(0).toUpperCase() + where.slice(1), kind: /legend|later tradition|debated/i.test(real) ? 'uncertain' : 'teaching' });
      }
    }
    // An explained idea always points to the chapter about it, so they can read it themselves.
    if (chapter[0] && !sources.length) {
      const c = chapter[0];
      sources.push({ label: `${c.title}${c.section ? `, ${c.section}` : ''}`, kind: 'teaching', bookId: c.book_id, paragraph: c.paragraph });
    }
    if (!reply) {
      if (counts) await refund(kind);
      return json({ error: 'busy' }, 503);
    }

    return json({ reply, sources, followups, engine: raw.model });
  } catch (e) {
    console.error(e);
    return json({ error: 'Something went wrong.' }, 500);
  }
});
