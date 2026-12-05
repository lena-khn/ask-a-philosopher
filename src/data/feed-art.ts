// Paintings shown on Home "Discover" cards, so the feed isn't only text.
// Each thinker gets public-domain paintings that fit their time, place or ideas (the same images
// as the book covers; credits in image-credits.md). The card always prints the painting's credit,
// so a mood picture is never passed off as a portrait of the person.
import { COVER_ART, type CoverArtKey } from './covers';

const BY_THINKER: Record<string, CoverArtKey[]> = {
  socrates: ['death', 'athens'],
  plato: ['athens', 'mosaic'],
  aristotle: ['aristotle', 'athens'],
  alexander: ['issus', 'darius'],
  epictetus: ['mosaic', 'pericles'],
  'marcus-aurelius': ['lastwords', 'marcus'],
  seneca: ['pericles', 'homer'],
  nietzsche: ['wanderer', 'storm', 'chalk'],
  'ibn-sina': ['astronomer', 'geographer'],
  buddha: ['meditation', 'moon'],
  'lao-tzu': ['fankuan'],
  confucius: ['fankuan'],
  diogenes: ['diogenes'],
  epicurus: ['primavera', 'parnassus'],
  kant: ['astronomer', 'geographer'],
  schopenhauer: ['isle', 'melencolia'],
  descartes: ['meditation', 'astronomer'],
  kierkegaard: ['monk', 'abbey'],
  'al-ghazali': ['meditation', 'astronomer'],
  'ibn-rushd': ['athens'],
  machiavelli: ['goodgov', 'sanromano'],
  musashi: ['moon', 'monk'],
  spinoza: ['geographer', 'meditation'],
  locke: ['airpump'],
  camus: ['icarus', 'desolation'],
  bacon: ['airpump', 'geographer'],
  napoleon: ['arcole', 'alps', 'sphinx'],
  emerson: ['oxbow', 'kindred'],
  jung: ['nightmare', 'melencolia'],
  wollstonecraft: ['sabine', 'horatii'],
};
const FALLBACK: CoverArtKey[] = ['moon', 'monk', 'wanderer', 'parnassus'];

/** A painting for a card about this thinker; `seed` (the card's key) picks among their paintings. */
export function feedArt(thinkerId: string, seed: string) {
  const list = BY_THINKER[thinkerId] ?? FALLBACK;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const key = list[Math.abs(h) % list.length];
  return COVER_ART[key];
}
