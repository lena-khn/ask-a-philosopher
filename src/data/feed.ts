// Home "Discover" feed: an endless, mixed stream — passages, ideas, facts, questions, debates,
// books, paintings and philosopher spotlights. Every open (and every pull-to-refresh) starts a new
// order, so the top of the feed is always fresh.
//
// Accuracy (rule 4): passages are taken word for word from the books at runtime. Ideas, facts and
// debate summaries are short explanations written for the app — never shown as quotations.
import { BOOKS, loadBook } from './books';
import type { ArtKey } from './daily';
import { PHILOSOPHERS } from './philosophers';

export type FeedItem =
  | { kind: 'passage'; key: string; bookId: string; paragraph: number; text: string; title: string; authorId: string; translator: string | null }
  | { kind: 'idea'; key: string; title: string; school: string; body: string; authorId: string }
  | { kind: 'fact'; key: string; body: string; authorId: string }
  | { kind: 'question'; key: string; question: string; authorId: string }
  | { kind: 'debate'; key: string; topic: string; a: { id: string; view: string }; b: { id: string; view: string } }
  | { kind: 'book'; key: string; bookId: string }
  | { kind: 'art'; key: string; art: ArtKey; note: string }
  | { kind: 'spotlight'; key: string; authorId: string };

export const IDEAS: Omit<Extract<FeedItem, { kind: 'idea' }>, 'kind' | 'key'>[] = [
  { title: 'The dichotomy of control', school: 'Stoicism', authorId: 'epictetus', body: 'Some things are up to us — our judgements, choices and efforts — and some are not: other people, reputation, the weather. Epictetus taught that most distress comes from treating the second kind as if it were the first.' },
  { title: 'Memento mori', school: 'Stoicism', authorId: 'marcus-aurelius', body: '“Remember you will die.” For the Stoics this was not gloomy: keeping death in view makes the present day sharper and petty worries smaller. Marcus Aurelius returns to it again and again in his notes.' },
  { title: 'Amor fati', school: 'Nietzsche', authorId: 'nietzsche', body: 'Love of fate: not merely putting up with what happens, but wanting nothing to be different — past, future, for all eternity. Nietzsche called it his formula for greatness in a human being.' },
  { title: 'Eudaimonia', school: 'Aristotle', authorId: 'aristotle', body: 'Usually translated “happiness”, but closer to “flourishing”: a whole life lived well, through the activity of virtue. For Aristotle it is something you do over a lifetime, not a mood you have.' },
  { title: 'The golden mean', school: 'Aristotle', authorId: 'aristotle', body: 'Each virtue sits between two vices: courage between cowardice and rashness, generosity between stinginess and extravagance. The mean is not the exact middle — it depends on the person and the situation.' },
  { title: 'The allegory of the cave', school: 'Plato', authorId: 'plato', body: 'Prisoners chained in a cave take shadows on the wall for reality. One is freed, climbs into the sunlight, and returns to tell the others — who don’t believe him. Plato uses it in the Republic to picture education.' },
  { title: 'The Socratic method', school: 'Socrates', authorId: 'socrates', body: 'Ask someone to define what they claim to know — courage, justice, piety — then test the definition with examples until it breaks. The goal is not to win but to discover together that we know less than we thought.' },
  { title: 'Wu wei', school: 'Taoism', authorId: 'lao-tzu', body: '“Non-forcing” or effortless action: acting in harmony with how things naturally move, like water finding its way around a stone, instead of straining against them.' },
  { title: 'The Four Noble Truths', school: 'Buddhism', authorId: 'buddha', body: 'Life involves dukkha — suffering or unsatisfactoriness; it arises from craving; it can end; and there is a path to its ending, the Noble Eightfold Path.' },
  { title: 'Ataraxia', school: 'Epicureanism', authorId: 'epicurus', body: 'Tranquillity: freedom from mental disturbance. Epicurus thought it came from simple pleasures, good friends and freedom from fear — especially the fear of death and of the gods.' },
  { title: 'The categorical imperative', school: 'Kant', authorId: 'kant', body: 'Act only on a rule you could will to become a universal law. If everyone did what you are about to do, could the world still work? Kant also put it as: treat people never merely as means.' },
  { title: 'Cogito, ergo sum', school: 'Rationalism', authorId: 'descartes', body: '“I think, therefore I am.” Doubting everything he could, Descartes found one thing he could not doubt: that he, the doubter, was thinking — and so existed.' },
  { title: 'The will to power', school: 'Nietzsche', authorId: 'nietzsche', body: 'Nietzsche’s name for the basic drive of living things: not just to survive but to grow, overcome and express their strength — including overcoming oneself.' },
  { title: 'The absurd', school: 'Absurdism', authorId: 'camus', body: 'The clash between our hunger for meaning and a universe that stays silent. Camus’s answer was neither despair nor false hope, but to live fully and freely in spite of it.' },
  { title: 'Tabula rasa', school: 'Empiricism', authorId: 'locke', body: 'A “blank slate”: Locke argued that the mind has no ideas at birth and that all knowledge comes from experience.' },
  { title: 'Ren — humaneness', school: 'Confucianism', authorId: 'confucius', body: 'The central Confucian virtue: goodness towards others, shown through respect, loyalty and proper conduct in everyday relationships.' },
  { title: 'Living according to nature', school: 'Cynicism', authorId: 'diogenes', body: 'The Cynics rejected wealth, status and convention as unnecessary. Diogenes tried to show, by living with almost nothing, how little a person really needs.' },
  { title: 'The leap of faith', school: 'Existentialism', authorId: 'kierkegaard', body: 'For Kierkegaard, faith cannot be reached by reasoning alone. At some point a person must commit — passionately and without proof.' },
  { title: 'Impermanence', school: 'Buddhism', authorId: 'buddha', body: 'Anicca: everything that arises also passes away — moods, possessions, people, ourselves. Seeing this clearly loosens the grip of clinging.' },
  { title: 'Time as our only possession', school: 'Stoicism', authorId: 'seneca', body: 'Seneca argued that life is long enough if we use it well; we lose it by letting others spend it for us. Guard your time more carefully than your money.' },
  { title: 'The four idols', school: 'Empiricism', authorId: 'bacon', body: 'Bacon named four things that mislead the mind: human nature itself (the tribe), our own quirks (the cave), the words we use (the marketplace) and grand systems we take on trust (the theatre).' },
  { title: 'Self-reliance', school: 'Transcendentalism', authorId: 'emerson', body: 'Emerson thought that what we most need is to trust our own perception. Going along with everyone else feels safe, but it slowly costs us ourselves.' },
  { title: 'The shadow', school: 'Psychology', authorId: 'jung', body: 'Jung’s name for the parts of ourselves we would rather not see. Pushed out of sight, they tend to come back — often as what irritates us most in other people.' },
  { title: 'Equal reason', school: 'Enlightenment', authorId: 'wollstonecraft', body: 'Wollstonecraft argued that women seem weaker only because they are raised to be. Give them the same education, and they can show the same reason and virtue.' },
  { title: 'Careers open to talent', school: 'Napoleon', authorId: 'napoleon', body: 'Rank should go to ability, not to birth. Napoleon’s army and state promoted people of modest origins — while he himself ended by making a new nobility and crowning himself.' },
];

export const FACTS: Omit<Extract<FeedItem, { kind: 'fact' }>, 'kind' | 'key'>[] = [
  { authorId: 'socrates', body: 'Socrates never wrote anything. Almost everything we know of him comes from Plato, Xenophon and the comic playwright Aristophanes.' },
  { authorId: 'marcus-aurelius', body: 'Marcus Aurelius wrote his Meditations in Greek, not Latin — private notes to himself, many written while on military campaign.' },
  { authorId: 'epictetus', body: 'Epictetus was born a slave. His name simply means “acquired” in Greek.' },
  { authorId: 'seneca', body: 'Seneca was tutor and later adviser to the emperor Nero — who eventually ordered him to take his own life.' },
  { authorId: 'aristotle', body: 'Aristotle was the tutor of the young Alexander the Great before founding his own school, the Lyceum, in Athens.' },
  { authorId: 'plato', body: 'Plato founded the Academy in Athens around 387 BC. The word “academic” comes from it.' },
  { authorId: 'diogenes', body: 'Diogenes of Sinope reportedly lived in a large ceramic jar in the Athenian marketplace.' },
  { authorId: 'nietzsche', body: 'Nietzsche became a professor of classical philology at Basel at just 24.' },
  { authorId: 'ibn-sina', body: 'Ibn Sina’s Canon of Medicine was used as a medical textbook in Europe for centuries.' },
  { authorId: 'descartes', body: '“I think, therefore I am” first appeared in French — “je pense, donc je suis” — in Descartes’ Discourse on the Method (1637).' },
  { authorId: 'confucius', body: 'The Analects were not written by Confucius himself: his followers collected his sayings after his death.' },
  { authorId: 'epictetus', body: 'The word “stoic” comes from the Stoa Poikile, the painted porch in Athens where Zeno of Citium taught.' },
  { authorId: 'machiavelli', body: 'Machiavelli wrote The Prince in 1513, after he had lost his post in Florence and been imprisoned.' },
  { authorId: 'spinoza', body: 'Spinoza earned part of his living grinding optical lenses.' },
  { authorId: 'kierkegaard', body: 'Kierkegaard published many of his books under pseudonyms, sometimes letting one pseudonym argue with another.' },
  { authorId: 'camus', body: 'Albert Camus won the Nobel Prize in Literature in 1957, when he was only 43.' },
  { authorId: 'epicurus', body: 'Epicurus’s school in Athens was called “the Garden”, and it admitted women and slaves.' },
  { authorId: 'lao-tzu', body: '“Lao Tzu” is a title rather than a name: it means “Old Master”. Whether one person wrote the Tao Te Ching is still debated.' },
  { authorId: 'ibn-sina', body: 'Ibn Sina’s autobiography says he had mastered medicine by around 18.' },
  { authorId: 'kant', body: 'Kant spent almost his whole life in and around Königsberg, yet wrote about the whole of human knowledge.' },
  { authorId: 'alexander', body: 'Before he died at 32, Alexander had led his army from Greece through Egypt and Persia to the Indus river.' },
  { authorId: 'buddha', body: 'The Buddha’s teachings were passed on orally for generations before they were written down.' },
  { authorId: 'bacon', body: 'Bacon rose to be Lord Chancellor of England, then lost everything in 1621 after admitting he had taken gifts from people with cases before him.' },
  { authorId: 'napoleon', body: 'Napoleon was born on Corsica in 1769, the year after France acquired the island from Genoa, and spoke Corsican before French.' },
  { authorId: 'emerson', body: 'Emerson was a minister until 1832, when he left his Boston pulpit because he no longer believed in the Lord’s Supper as a rite.' },
  { authorId: 'jung', body: 'When Jung and Freud first met in 1907, they are said to have talked for some thirteen hours.' },
  { authorId: 'wollstonecraft', body: 'Mary Wollstonecraft died days after giving birth to the daughter who grew up to write Frankenstein: Mary Shelley.' },
];

const QUESTIONS: Omit<Extract<FeedItem, { kind: 'question' }>, 'kind' | 'key'>[] = [
  { authorId: 'socrates', question: 'What do you believe that you have never really examined?' },
  { authorId: 'marcus-aurelius', question: 'If today were your last day, what would you stop worrying about?' },
  { authorId: 'epictetus', question: 'What is bothering you right now — and is it actually in your control?' },
  { authorId: 'seneca', question: 'Where did your time go this week? Who decided?' },
  { authorId: 'nietzsche', question: 'Which of your values did you choose, and which did you simply inherit?' },
  { authorId: 'aristotle', question: 'What habit would make you a better person if you practised it for a year?' },
  { authorId: 'buddha', question: 'What are you holding on to that keeps hurting you?' },
  { authorId: 'plato', question: 'What “shadows” do you mistake for reality — on your screen, in your opinions?' },
  { authorId: 'alexander', question: 'What would you attempt if you were not afraid of failing?' },
  { authorId: 'ibn-sina', question: 'If you had no body and no senses, would you still know that you exist?' },
  { authorId: 'lao-tzu', question: 'Where in your life are you forcing something that would flow on its own?' },
  { authorId: 'confucius', question: 'How do you treat the people who can do nothing for you?' },
  { authorId: 'diogenes', question: 'What do you own that actually owns you?' },
  { authorId: 'camus', question: 'If life has no given meaning, what meaning will you give it today?' },
  { authorId: 'bacon', question: 'What would change your mind about something you are sure of?' },
  { authorId: 'napoleon', question: 'Which decision are you putting off, and what are you waiting to learn?' },
  { authorId: 'emerson', question: 'What would you think about this if nobody had told you what to think?' },
  { authorId: 'jung', question: 'Who irritates you most, and what might that say about you?' },
  { authorId: 'wollstonecraft', question: 'What were you taught to want — and who gains when you want it?' },
];

const DEBATES: Omit<Extract<FeedItem, { kind: 'debate' }>, 'kind' | 'key'>[] = [
  { topic: 'Is pleasure the goal of life?', a: { id: 'epicurus', view: 'Yes — simple pleasures and freedom from pain and fear.' }, b: { id: 'epictetus', view: 'No — virtue is the only good; pleasure is indifferent.' } },
  { topic: 'Should you follow the rules of society?', a: { id: 'confucius', view: 'Yes — good conduct and ritual hold people together.' }, b: { id: 'diogenes', view: 'No — most conventions are foolish; live by nature.' } },
  { topic: 'Is suffering something to accept or to end?', a: { id: 'marcus-aurelius', view: 'Accept it as part of nature, and act well within it.' }, b: { id: 'buddha', view: 'Understand its cause — craving — and it can end.' } },
  { topic: 'Where do our values come from?', a: { id: 'plato', view: 'From eternal truths — the Form of the Good.' }, b: { id: 'nietzsche', view: 'From people — and they can be re-made.' } },
  { topic: 'Should a leader be loved or feared?', a: { id: 'machiavelli', view: 'Better feared than loved, if you cannot be both.' }, b: { id: 'confucius', view: 'Lead by virtue, and people will follow willingly.' } },
  { topic: 'Can reason alone lead to the truth?', a: { id: 'descartes', view: 'Yes — clear and distinct ideas can be trusted.' }, b: { id: 'al-ghazali', view: 'Reason has limits; some certainty comes another way.' } },
  { topic: 'Is ambition a virtue?', a: { id: 'alexander', view: 'Glory is won by daring what others will not.' }, b: { id: 'seneca', view: 'The one who wants less is the one who has enough.' } },
  { topic: 'Can you trust your own mind?', a: { id: 'emerson', view: 'Yes — trust your own perception before anyone else’s opinion.' }, b: { id: 'bacon', view: 'Not yet — the mind is full of idols; test everything.' } },
  { topic: 'Is ambition worth its cost?', a: { id: 'napoleon', view: 'Yes — talent must act, and act at once.' }, b: { id: 'seneca', view: 'No — wanting less is what makes you free.' } },
];

const ART_NOTES: { art: ArtKey; note: string }[] = [
  { art: 'deathOfSocrates', note: 'Jacques-Louis David painted Socrates calmly reaching for the hemlock while his friends despair — the scene Plato describes at the end of the Phaedo.' },
  { art: 'mosaic', note: 'This Roman mosaic from Pompeii is often thought to show Plato’s Academy: philosophers in conversation beneath a tree.' },
  { art: 'diogenes', note: 'Jean-Léon Gérôme’s Diogenes (1860): the philosopher in his jar, lighting his lamp — searching, the story goes, for an honest man.' },
  { art: 'marcusBust', note: 'Marcus Aurelius: emperor of Rome, and author of a private notebook that has become one of the most-read books of philosophy.' },
];

// ───────── Passages: good-length paragraphs from the bundled books ─────────
type Pick = { bookId: string; paragraph: number };
let passagePool: Pick[] | null = null;
function pool(): Pick[] {
  if (passagePool) return passagePool;
  passagePool = [];
  for (const meta of BOOKS.filter((b) => b.bundled)) {
    const book = loadBook(meta.id);
    book?.paragraphs.forEach((p, i) => {
      if ('p' in p && p.p.length >= 140 && p.p.length <= 520 && !/^\[|footnote|transcriber/i.test(p.p)) passagePool!.push({ bookId: meta.id, paragraph: i });
    });
  }
  return passagePool;
}

// Small seeded random generator so a page of the feed is stable while you scroll.
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const PATTERN: FeedItem['kind'][] = ['passage', 'idea', 'spotlight', 'question', 'passage', 'fact', 'book', 'debate', 'passage', 'idea', 'art', 'fact'];
const englishBooks = BOOKS.filter((b) => b.language === 'en');

/** One page of the feed. `seed` changes every visit; `page` grows as you scroll. */
export function feedPage(seed: number, page: number, size = PATTERN.length): FeedItem[] {
  const r = rng(seed * 7919 + page * 104729);
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)];
  const out: FeedItem[] = [];
  for (let i = 0; i < size; i++) {
    const kind = PATTERN[(i + page * 5) % PATTERN.length];
    const key = `${seed}-${page}-${i}`;
    if (kind === 'passage') {
      const p = pick(pool());
      const book = p && loadBook(p.bookId);
      const block = book?.paragraphs[p.paragraph];
      if (!book || !block || !('p' in block)) continue;
      out.push({ kind, key, bookId: p.bookId, paragraph: p.paragraph, text: block.p, title: book.title, authorId: book.author, translator: book.translator });
    } else if (kind === 'idea') out.push({ kind, key, ...pick(IDEAS) });
    else if (kind === 'fact') out.push({ kind, key, ...pick(FACTS) });
    else if (kind === 'question') out.push({ kind, key, ...pick(QUESTIONS) });
    else if (kind === 'debate') out.push({ kind, key, ...pick(DEBATES) });
    else if (kind === 'book') out.push({ kind, key, bookId: pick(englishBooks).id });
    else if (kind === 'art') out.push({ kind, key, ...pick(ART_NOTES) });
    else out.push({ kind: 'spotlight', key, authorId: pick(PHILOSOPHERS).id });
  }
  return out;
}
