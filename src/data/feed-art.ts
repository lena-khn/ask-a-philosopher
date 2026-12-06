// Pictures shown on Home "Discover" cards, so the feed isn't only text.
// Each thinker gets the same famous images as their book covers: their well-known portrait or bust,
// or artwork long tied to them (credits in image-credits.md). Thinkers with no authentic likeness
// (Ibn Sina, al-Ghazali) and modern thinkers whose portraits are not public domain get a general
// image of ancient philosophy instead of an invented face. The card always prints the credit.
import { COVER_ART, type CoverArtKey } from './covers';

const BY_THINKER: Record<string, CoverArtKey[]> = {
  socrates: ['socrates', 'death'],
  plato: ['plato', 'athens', 'academy'],
  aristotle: ['aristotleBust', 'aristotle'],
  alexander: ['alexander'],
  epictetus: ['epictetus'],
  'marcus-aurelius': ['marcus', 'marcusRelief', 'lastwords'],
  seneca: ['seneca'],
  nietzsche: ['nietzsche1882', 'wanderer', 'nietzscheMunch'],
  buddha: ['buddha'],
  'lao-tzu': ['laozi'],
  confucius: ['confucius', 'confuciusTang'],
  diogenes: ['diogenes'],
  epicurus: ['athens'],
  kant: ['kant', 'kant1790'],
  schopenhauer: ['schopenhauer', 'schopenhauerRuhl'],
  descartes: ['descartes'],
  kierkegaard: ['kierkegaard'],
  'ibn-rushd': ['averroes'],
  machiavelli: ['machiavelli'],
  musashi: ['musashi'],
  spinoza: ['spinoza'],
  locke: ['locke'],
  bacon: ['bacon', 'novumOrganum'],
  napoleon: ['napoleonArcole', 'napoleonAlps', 'napoleonSphinx'],
  emerson: ['emerson'],
  wollstonecraft: ['wollstonecraft', 'wollstonecraft1790'],
};
const FALLBACK: CoverArtKey[] = ['athens', 'academy'];

/** A picture for a card about this thinker; `seed` (the card's key) picks among their pictures. */
export function feedArt(thinkerId: string, seed: string) {
  const list = BY_THINKER[thinkerId] ?? FALLBACK;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const key = list[Math.abs(h) % list.length];
  return COVER_ART[key];
}
