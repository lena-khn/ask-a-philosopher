// Book covers. Each book has its own cover picture, baked by tools/build-covers.py from famous-edition art:
// the painting long used on that book, or one of its subject or of the person it is about (Friedrich's
// Wanderer for Zarathustra, five different Deaths of Socrates for the trial dialogues, Saenredam's Cave for
// the Republic) — each book its own painting, layout and colour, so no two covers look alike.
// Thinkers with no authentic likeness (al-Ghazali, Ibn Sina) get an ornament instead of a made-up face.
// COVER_ART below is the same art, used whole by the Home feed cards (credits in image-credits.md).
import { BOOKS, type BookMeta } from './books';
import { COVER_IMAGES } from './cover-images';
import PLAN from './cover-plan.json';

export type CoverMotif = 'sun' | 'lotus' | 'wave' | 'star' | 'laurel' | 'column';
/** Where to anchor the crop (like CSS object-position), so faces are not cut off. */
export type ArtFocus = { top: string; left?: string };

const FACE: ArtFocus = { top: '18%' };
const art = (image: number, credit: string, focus: ArtFocus = FACE) => ({ image, credit, focus });

export const COVER_ART = {
  // Portraits and likenesses of the authors
  machiavelli: art(require('@/assets/art/machiavelli-santi-di-tito.jpg'), 'Santi di Tito, Portrait of Niccolò Machiavelli'),
  marcus: art(require('@/assets/art/marcus-bust.jpg'), 'Bust of Marcus Aurelius'),
  marcusRelief: art(require('@/assets/art/marcus-relief.jpg'), 'Relief from a monument to Marcus Aurelius (Louvre)', { top: '30%' }),
  lastwords: art(require('@/assets/art/lastwords.jpg'), 'Delacroix, Last Words of Marcus Aurelius (detail)', { top: '50%' }),
  nietzsche1882: art(require('@/assets/art/nietzsche-1882.jpg'), 'Friedrich Nietzsche, photograph by Gustav Schultze, 1882'),
  nietzsche1872: art(require('@/assets/art/nietzsche-1872.jpg'), 'Friedrich Nietzsche, photograph, c. 1872'),
  nietzscheOlde: art(require('@/assets/art/nietzsche-olde.jpg'), 'Hans Olde, Friedrich Nietzsche (1899)'),
  nietzscheMunch: art(require('@/assets/art/nietzsche-munch.jpg'), 'Edvard Munch, Friedrich Nietzsche (1906)', { top: '30%' }),
  plato: art(require('@/assets/art/plato-bust.jpg'), 'Bust of Plato (Roman copy after Silanion)'),
  socrates: art(require('@/assets/art/socrates-bust.jpg'), 'Bust of Socrates (Louvre)'),
  aristotleBust: art(require('@/assets/art/aristotle-bust.jpg'), 'Bust of Aristotle (Roman copy after Lysippos)'),
  aristotle: art(require('@/assets/art/rembrandt-aristotle.jpg'), 'Rembrandt, Aristotle with a Bust of Homer'),
  epictetus: art(require('@/assets/art/epictetus.jpg'), 'Epictetus, frontispiece to the Enchiridion (Oxford, 1715)'),
  seneca: art(require('@/assets/art/seneca-rubens.jpg'), 'Rubens, The Death of Seneca', { top: '25%' }),
  laozi: art(require('@/assets/art/laozi-ox.jpg'), 'Zhang Lu, Laozi Riding an Ox', { top: '45%' }),
  confucius: art(require('@/assets/art/confucius.jpg'), 'Portrait of Confucius (1770)'),
  confuciusTang: art(require('@/assets/art/confucius-tang.jpg'), 'Confucius, after Wu Daozi'),
  buddha: art(require('@/assets/art/buddha-gandhara.jpg'), 'Standing Buddha, Gandhara (Tokyo National Museum)'),
  musashi: art(require('@/assets/art/musashi.jpg'), 'Portrait of Miyamoto Musashi (Edo period)', { top: '30%' }),
  kant: art(require('@/assets/art/kant-becker.jpg'), 'Johann Gottlieb Becker, Immanuel Kant (1768)'),
  kant1790: art(require('@/assets/art/kant-1790.jpg'), 'Immanuel Kant, portrait c. 1790'),
  schopenhauer: art(require('@/assets/art/schopenhauer-1859.jpg'), 'Arthur Schopenhauer, photograph by Johann Schäfer, 1859'),
  schopenhauerRuhl: art(require('@/assets/art/schopenhauer-ruhl.jpg'), 'Ludwig Sigismund Ruhl, Arthur Schopenhauer (1815)'),
  kierkegaard: art(require('@/assets/art/kierkegaard.jpg'), 'Niels Christian Kierkegaard, Søren Kierkegaard (c. 1840)'),
  spinoza: art(require('@/assets/art/spinoza.jpg'), 'Portrait of Baruch Spinoza (c. 1665)'),
  descartes: art(require('@/assets/art/descartes-hals.jpg'), 'After Frans Hals, Portrait of René Descartes'),
  locke: art(require('@/assets/art/locke-kneller.jpg'), 'Godfrey Kneller, John Locke (1697)'),
  wollstonecraft: art(require('@/assets/art/wollstonecraft-opie.jpg'), 'John Opie, Mary Wollstonecraft (c. 1797)'),
  wollstonecraft1790: art(require('@/assets/art/wollstonecraft-opie-1790.jpg'), 'John Opie, Mary Wollstonecraft (c. 1790)'),
  emerson: art(require('@/assets/art/emerson.jpg'), 'Ralph Waldo Emerson, photograph by Josiah Johnson Hawes, 1857'),
  bacon: art(require('@/assets/art/bacon-somer.jpg'), 'Paul van Somer, Francis Bacon (1617)'),
  alexander: art(require('@/assets/art/alexander-mosaic.jpg'), 'Alexander Mosaic, Pompeii (detail)', { top: '30%' }),
  averroes: art(require('@/assets/art/averroes-bonaiuto.jpg'), 'Andrea di Bonaiuto, Averroes (detail); photo Sailko, CC BY 3.0', { top: '30%' }),
  diogenes: art(require('@/assets/art/diogenes.jpg'), 'Gérôme, Diogenes', { top: '40%' }),
  napoleonAlps: art(require('@/assets/art/alps.jpg'), 'David, Napoleon Crossing the Alps', { top: '25%' }),
  napoleonArcole: art(require('@/assets/art/arcole.jpg'), 'Gros, Bonaparte at the Bridge of Arcole'),
  napoleonCoronation: art(require('@/assets/art/coronation.jpg'), 'David, The Coronation of Napoleon (detail)', { top: '40%' }),
  napoleonSphinx: art(require('@/assets/art/sphinx.jpg'), 'Gérôme, Bonaparte before the Sphinx', { top: '50%' }),
  // Artwork long tied to one work
  wanderer: art(require('@/assets/art/wanderer.jpg'), 'Friedrich, Wanderer above the Sea of Fog', { top: '30%' }),
  athens: art(require('@/assets/art/school-of-athens.jpg'), 'Raphael, The School of Athens', { top: '45%' }),
  death: art(require('@/assets/art/death-of-socrates.jpg'), 'David, The Death of Socrates', { top: '45%' }),
  symposium: art(require('@/assets/art/feuerbach-symposium.jpg'), 'Anselm Feuerbach, Plato’s Symposium (detail)', { top: '40%' }),
  academy: art(require('@/assets/art/mosaic.jpg'), 'Mosaic of Plato’s Academy, Pompeii', { top: '50%' }),
  novumOrganum: art(require('@/assets/art/bacon-novum-organum.jpg'), 'Engraved title page of the Novum Organum (1645)', { top: '55%' }),
  // First-edition title pages, for books in their original language
  pageZarathustra: art(require('@/assets/covers/thus-spoke-zarathustra.jpg'), 'Title page of the first edition (1883)', { top: '0%' }),
  pageJenseits: art(require('@/assets/covers/beyond-good-and-evil.jpg'), 'Title page of the first edition (1886)', { top: '0%' }),
  pageGoetzen: art(require('@/assets/covers/twilight-of-the-idols.jpg'), 'Title page of the first edition (1889)', { top: '0%' }),
  pageMenschliches: art(require('@/assets/covers/human-all-too-human.jpg'), 'Title page of the first edition (1878)', { top: '0%' }),
  pageUrtheilskraft: art(require('@/assets/covers/critique-of-judgment.jpg'), 'Title page of the first edition (1790)', { top: '0%' }),
  pageDiscours: art(require('@/assets/covers/discourse-on-the-method.jpg'), 'Title page of the first edition (1637)', { top: '0%' }),
} as const;
export type CoverArtKey = keyof typeof COVER_ART;

/** editorial: off-white paper over a torn-edge painting · classic: the painting full-bleed over a colour
 * band · motif: an ornament. Variant 1 flips the layout. */
export type CoverFamily = 'editorial' | 'classic' | 'motif';
export type Cover = { family: CoverFamily; variant: 0 | 1; image: number; paper: string; accent: string; num: string; credit: string; motif: CoverMotif };

type PlanEntry = { family: CoverFamily; variant: 0 | 1; paper: string; accent: string; num: string; credit: string };
const plan = PLAN as Record<string, PlanEntry>;
// No authentic likeness survives: an ornament from their own tradition, not an invented face.
const MOTIF_AUTHORS: Record<string, CoverMotif> = { 'al-ghazali': 'star', 'ibn-sina': 'star' };

export function coverFor(meta: BookMeta): Cover | undefined {
  const p = plan[meta.id];
  const image = COVER_IMAGES[meta.id];
  if (!p || !image) return undefined;
  return { ...p, image, motif: MOTIF_AUTHORS[meta.author] ?? 'laurel' };
}

/** "Raphael, The School of Athens", or '' for ornament covers. */
export function coverCredit(id: string): string {
  const meta = BOOKS.find((b) => b.id === id);
  return (meta && plan[meta.id]?.credit) || '';
}
