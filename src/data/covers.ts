// Which cover each book gets. No invented pairings: a book shows the picture its best-known editions
// carry — the author's famous portrait (Santi di Tito's Machiavelli, the 1882 photograph of Nietzsche,
// Becker's Kant…), the artwork long tied to that work (Friedrich's Wanderer for Zarathustra, David's
// Death of Socrates for the trial dialogues, Feuerbach's Symposium), or, for books in their original
// language, the title page of the first edition. All public domain (one photo CC BY: see its credit).
// Thinkers with no authentic likeness (al-Ghazali, Ibn Sina) get an ornament instead of a made-up face.
import { BOOKS, type BookMeta } from './books';

export type CoverLayout = 'panel' | 'full' | 'frame' | 'motif' | 'page';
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

export type Cover = { layout: CoverLayout; art?: CoverArtKey; motif: CoverMotif; tone: number };

/** Covers chosen book by book. */
const BY_ID: Record<string, [CoverArtKey, CoverLayout]> = {
  meditations: ['marcusRelief', 'panel'],
  'meditations-collier': ['marcus', 'frame'],
  'meditations-2680': ['lastwords', 'panel'],
  'the-meditations-of-the-emperor-marcus-aurelius-ant-55317': ['marcus', 'frame'],
  'novum-organum-45988': ['novumOrganum', 'frame'],
  'napoleons-maxims-of-war-50750': ['napoleonAlps', 'full'],
  'napoleons-letters-to-josephine-37499': ['napoleonArcole', 'panel'],
  'napoleons-appeal-to-the-british-nation-50118': ['napoleonAlps', 'panel'],
  'the-anabasis-of-alexander-46976': ['alexander', 'frame'],
  'plutarch-life-of-alexander': ['alexander', 'panel'],
  'the-lives-and-opinions-of-eminent-philosophers-57342': ['diogenes', 'panel'],
  'the-book-of-five-rings': ['musashi', 'panel'],
  'also-sprach-zarathustra-ein-buch-fur-alle-und-kein-7205': ['pageZarathustra', 'page'],
  'jenseits-von-gut-und-bose-7204': ['pageJenseits', 'page'],
  'gotzen-dammerung-7203': ['pageGoetzen', 'page'],
  'menschliches-allzumenschliches-ein-buch-fuer-freie-7207': ['pageMenschliches', 'page'],
  'kants-gesammelte-schriften-band-v-kritik-der-urthe-55925': ['pageUrtheilskraft', 'page'],
  'discours-de-la-methode-13846': ['pageDiscours', 'page'],
};

/** The artwork tied to a famous work, in any edition or language. First match wins. A fourth entry limits it
 * to one author (Xenophon also wrote a Symposium and an Apology). */
const BY_TITLE: [RegExp, CoverArtKey, CoverLayout, string?][] = [
  [/zarathust/i, 'wanderer', 'full'],
  [/\bprince\b|principe/i, 'machiavelli', 'panel'],
  [/republic|πολιτεία/i, 'athens', 'panel', 'plato'],
  [/symposium|banquet|συμπόσιον/i, 'symposium', 'panel', 'plato'],
  [/apology|apologia|απολογία|crito\b|phaedo\b|φαίδων|last days/i, 'death', 'panel', 'plato'],
  [/works of plato|dialogues of plato/i, 'academy', 'frame'],
  [/nicomachean|νικομάχεια/i, 'aristotle', 'panel'],
  [/birth of tragedy|geburt der trag/i, 'nietzsche1872', 'panel'],
  [/ecce homo/i, 'nietzscheMunch', 'panel'],
  [/antichrist|twilight|götzen/i, 'nietzscheOlde', 'panel'],
  [/beyond good|genealogy/i, 'nietzsche1882', 'panel'],
  [/world as will/i, 'schopenhauer', 'panel'],
  [/essays of arthur|aphorismen|essays of schopenhauer/i, 'schopenhauerRuhl', 'panel'],
  [/tao te ching|道德經|老子/i, 'laozi', 'panel'],
  [/dhammapada|path of virtue/i, 'buddha', 'panel'],
  [/enchiridion|encheiridion|discourses of epictetus|golden sayings/i, 'epictetus', 'panel'],
];

/** Otherwise, the author's famous portraits, taken in turn so neighbouring books differ. */
const BY_AUTHOR: Record<string, CoverArtKey[]> = {
  plato: ['plato'],
  socrates: ['socrates'],
  aristotle: ['aristotleBust', 'aristotle'],
  'marcus-aurelius': ['marcus', 'marcusRelief'],
  seneca: ['seneca'],
  epictetus: ['epictetus'],
  nietzsche: ['nietzsche1882', 'nietzscheOlde', 'nietzsche1872', 'nietzscheMunch'],
  kant: ['kant', 'kant1790'],
  schopenhauer: ['schopenhauer', 'schopenhauerRuhl'],
  kierkegaard: ['kierkegaard'],
  spinoza: ['spinoza'],
  descartes: ['descartes'],
  locke: ['locke'],
  machiavelli: ['machiavelli'],
  alexander: ['alexander'],
  bacon: ['bacon'],
  napoleon: ['napoleonCoronation', 'napoleonSphinx', 'napoleonArcole', 'napoleonAlps'],
  emerson: ['emerson'],
  wollstonecraft: ['wollstonecraft', 'wollstonecraft1790'],
  diogenes: ['diogenes'],
  'lao-tzu': ['laozi'],
  confucius: ['confucius', 'confuciusTang'],
  buddha: ['buddha'],
  musashi: ['musashi'],
  'ibn-rushd': ['averroes'],
};
// No authentic likeness survives: an ornament from their own tradition, not an invented face.
const MOTIF_AUTHORS: Record<string, CoverMotif> = { 'al-ghazali': 'star', 'ibn-sina': 'star' };
/** Plato's early dialogues are Socrates in conversation: his bust; the later ones get Plato's. */
const SOCRATIC = /charmides|laches|lysis|euthyphro|ευθύφρων|\bion\b|\bmeno\b|μένων|gorgias|protagoras|πρωταγόρας|euthydemus|ευθύδημος|menexenus|μενέξεν|cratylus|κρατύλος|phaedrus|φαίδρος|ιππίας/i;
// Portraits are never full-bleed: the title would sit on the face.
const LAYOUTS: CoverLayout[] = ['panel', 'frame'];

/** Place of each book among its own author's books, so neighbours on the shelf look different. */
const PLACE = new Map<string, number>();
const seen: Record<string, number> = {};
for (const b of BOOKS) {
  PLACE.set(b.id, seen[b.author] ?? 0);
  seen[b.author] = (seen[b.author] ?? 0) + 1;
}

const cache = new Map<string, Cover>();
export function coverFor(meta: BookMeta): Cover {
  const hit = cache.get(meta.id);
  if (hit) return hit;
  const n = PLACE.get(meta.id) ?? 0;
  const motif = MOTIF_AUTHORS[meta.author] ?? 'laurel';
  const layout = LAYOUTS[n % LAYOUTS.length];
  const byId = BY_ID[meta.id];
  const famous = BY_TITLE.find(([re, , , who]) => re.test(meta.title) && (!who || who === meta.author));
  let cover: Cover;
  if (byId) cover = { layout: byId[1], art: byId[0], motif, tone: n };
  else if (famous) {
    // The same work in several editions keeps its picture but changes layout.
    const repeat = BOOKS.filter((b) => famous[0].test(b.title) && (!famous[3] || famous[3] === b.author)).findIndex((b) => b.id === meta.id);
    const order: CoverLayout[] = [famous[2], famous[2] === 'frame' ? 'panel' : 'frame'];
    cover = { layout: order[Math.max(0, repeat) % order.length], art: famous[1], motif, tone: n };
  } else if (meta.author === 'plato' && SOCRATIC.test(meta.title)) cover = { layout, art: 'socrates', motif, tone: n };
  else {
    const arts = BY_AUTHOR[meta.author];
    cover = arts ? { layout, art: arts[n % arts.length], motif, tone: n } : { layout: 'motif', motif, tone: n };
  }
  cache.set(meta.id, cover);
  return cover;
}

/** "Santi di Tito, Portrait of Niccolò Machiavelli", or '' for ornament covers. */
export function coverCredit(id: string): string {
  const meta = BOOKS.find((b) => b.id === id);
  const key = meta ? coverFor(meta).art : undefined;
  return key ? COVER_ART[key].credit : '';
}
