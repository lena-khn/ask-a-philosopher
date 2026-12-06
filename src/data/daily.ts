// Daily passages. Rule 4 (historical accuracy): the text is never typed in by hand.
// Each entry points at a paragraph in a bundled source book; the app takes the exact
// words from the book and refuses to show the passage if they can't be found.
// Each passage's picture is its author (portrait, bust or statue), never a painting of someone else.
import { loadBook } from './books';

export const ART = {
  mosaic: { source: require('@/assets/art/mosaic.jpg'), caption: 'Plato’s Academy, Roman mosaic from Pompeii' },
  deathOfSocrates: { source: require('@/assets/art/death-of-socrates.jpg'), caption: 'The Death of Socrates, Jacques-Louis David, 1787' },
  diogenes: { source: require('@/assets/art/diogenes.jpg'), caption: 'Diogenes, Jean-Léon Gérôme, 1860' },
  marcusBust: { source: require('@/assets/art/marcus-bust.jpg'), caption: 'Marcus Aurelius, marble bust' },
  epictetus: { source: require('@/assets/art/epictetus.jpg'), caption: 'Epictetus, frontispiece to the Enchiridion (Oxford, 1715)' },
  buddha: { source: require('@/assets/art/buddha-gandhara.jpg'), caption: 'Standing Buddha, Gandhara (Tokyo National Museum)' },
  nietzsche: { source: require('@/assets/art/nietzsche-1882.jpg'), caption: 'Friedrich Nietzsche, photograph by Gustav Schultze, 1882' },
} as const;
export type ArtKey = keyof typeof ART;

type Entry = { bookId: string; paragraph: number; quote: string; cite: string; question: string; art: ArtKey };

const ENTRIES: Entry[] = [
  { bookId: 'meditations', paragraph: 74, quote: 'Do not act as if thou wert going to live ten thousand years. Death hangs over thee. While thou livest, while it is in thy power, be good.', cite: 'Meditations IV.17 · tr. George Long', question: 'What would you do today if you took this seriously?', art: 'marcusBust' },
  { bookId: 'enchiridion', paragraph: 2, quote: 'There are things which are within our power, and there are things which are beyond our power.', cite: 'Enchiridion 1 · tr. T. W. Higginson', question: 'What is worrying you that is not in your power?', art: 'epictetus' },
  { bookId: 'dhammapada', paragraph: 14, quote: 'For hatred does not cease by hatred at any time: hatred ceases by love, this is an old rule.', cite: 'Dhammapada, verse 5 · tr. F. Max Müller', question: 'Who could you answer with patience instead of anger this week?', art: 'buddha' },
  { bookId: 'beyond-good-and-evil', paragraph: 161, quote: 'He who fights with monsters should be careful lest he thereby become a monster.', cite: 'Beyond Good and Evil §146 · tr. Helen Zimmern', question: 'What are you fighting that is changing you?', art: 'nietzsche' },
  { bookId: 'meditations', paragraph: 21, quote: 'Begin the morning by saying to thyself, I shall meet with the busybody, the ungrateful, arrogant, deceitful, envious, unsocial.', cite: 'Meditations II.1 · tr. George Long', question: 'Who will test your patience today — and how will you meet them?', art: 'marcusBust' },
];

export type DailyPassage = Entry & { authorId: string; verified: true };

/** Returns today's passage, or null if its text can't be verified against the source. */
export function getDailyPassage(date = new Date()): DailyPassage | null {
  const day = Math.floor(date.getTime() / 86_400_000);
  const e = ENTRIES[day % ENTRIES.length];
  const book = loadBook(e.bookId);
  const block = book?.paragraphs[e.paragraph];
  if (!book || !block || !('p' in block) || !block.p.includes(e.quote)) return null;
  return { ...e, authorId: book.author, verified: true };
}

/** Discover cards: real excerpts, taken from the books at runtime. */
type DiscoverEntry = { bookId: string; paragraph: number; title: string; source: string; art?: ArtKey; strip?: RegExp };
const DISCOVER: DiscoverEntry[] = [
  { bookId: 'beyond-good-and-evil', paragraph: 7, title: 'The Will to Truth', source: 'Friedrich Nietzsche . Beyond Good and Evil, §1', art: 'nietzsche', strip: /^1\.\s*/ },
  { bookId: 'meditations', paragraph: 21, title: 'The Art of Living Among Others', source: 'Marcus Aurelius, Meditations, Book II, 1' },
];

export type DiscoverCard = DiscoverEntry & { excerpt: string };
export function getDiscover(): DiscoverCard[] {
  const out: DiscoverCard[] = [];
  for (const d of DISCOVER) {
    const block = loadBook(d.bookId)?.paragraphs[d.paragraph];
    if (!block || !('p' in block)) continue; // never show text we can't find in the source
    out.push({ ...d, excerpt: d.strip ? block.p.replace(d.strip, '') : block.p });
  }
  return out;
}

export const ALL_DAILY_ENTRIES = ENTRIES;
