// Which cover each book gets. Our own paperback designs (no publisher's branding), each printed with a
// public-domain painting that fits the book. Credits: image-credits.md.
import { BOOKS, type BookMeta } from './books';

export type CoverLayout = 'panel' | 'full' | 'frame' | 'motif';
export type CoverMotif = 'sun' | 'lotus' | 'wave' | 'star' | 'laurel' | 'column';

export const COVER_ART = {
  athens: { image: require('@/assets/art/school-of-athens.jpg'), credit: 'Raphael, The School of Athens' },
  death: { image: require('@/assets/art/death-of-socrates.jpg'), credit: 'David, The Death of Socrates' },
  aristotle: { image: require('@/assets/art/rembrandt-aristotle.jpg'), credit: 'Rembrandt, Aristotle with a Bust of Homer' },
  marcus: { image: require('@/assets/art/marcus-bust.jpg'), credit: 'Bust of Marcus Aurelius' },
  pericles: { image: require('@/assets/art/pericles.jpg'), credit: 'Foltz, Pericles’ Funeral Oration' },
  parnassus: { image: require('@/assets/art/parnassus.jpg'), credit: 'Raphael, The Parnassus' },
  homer: { image: require('@/assets/art/apotheosis-homer.jpg'), credit: 'Ingres, The Apotheosis of Homer' },
  ceiling: { image: require('@/assets/art/ceiling.jpg'), credit: 'Baroque ceiling fresco' },
  mosaic: { image: require('@/assets/art/mosaic.jpg'), credit: 'Mosaic of Plato’s Academy, Pompeii' },
  diogenes: { image: require('@/assets/art/diogenes.jpg'), credit: 'Gérôme, Diogenes' },
  abbey: { image: require('@/assets/art/abbey.jpg'), credit: 'Friedrich, The Abbey in the Oakwood' },
  astronomer: { image: require('@/assets/art/astronomer.jpg'), credit: 'Vermeer, The Astronomer' },
  bacchus: { image: require('@/assets/art/bacchus.jpg'), credit: 'Titian, Bacchus and Ariadne' },
  chalk: { image: require('@/assets/art/chalk.jpg'), credit: 'Friedrich, Chalk Cliffs on Rügen' },
  darius: { image: require('@/assets/art/darius.jpg'), credit: 'Veronese, The Family of Darius before Alexander' },
  fankuan: { image: require('@/assets/art/fankuan.jpg'), credit: 'Fan Kuan, Travelers among Mountains and Streams' },
  geographer: { image: require('@/assets/art/geographer.jpg'), credit: 'Vermeer, The Geographer' },
  goodgov: { image: require('@/assets/art/goodgov.jpg'), credit: 'Lorenzetti, Allegory of Good Government' },
  horatii: { image: require('@/assets/art/horatii.jpg'), credit: 'David, Oath of the Horatii' },
  icarus: { image: require('@/assets/art/icarus.jpg'), credit: 'Bruegel, Landscape with the Fall of Icarus' },
  isle: { image: require('@/assets/art/isle.jpg'), credit: 'Böcklin, Isle of the Dead' },
  issus: { image: require('@/assets/art/issus.jpg'), credit: 'Altdorfer, The Battle of Alexander at Issus' },
  meditation: { image: require('@/assets/art/meditation.jpg'), credit: 'Rembrandt, Philosopher in Meditation' },
  melencolia: { image: require('@/assets/art/melencolia.jpg'), credit: 'Dürer, Melencolia I' },
  monk: { image: require('@/assets/art/monk.jpg'), credit: 'Friedrich, The Monk by the Sea' },
  moon: { image: require('@/assets/art/moon.jpg'), credit: 'Friedrich, Two Men Contemplating the Moon' },
  pallas: { image: require('@/assets/art/pallas.jpg'), credit: 'Botticelli, Pallas and the Centaur' },
  primavera: { image: require('@/assets/art/primavera.jpg'), credit: 'Botticelli, Primavera' },
  sabine: { image: require('@/assets/art/sabine.jpg'), credit: 'David, The Intervention of the Sabine Women' },
  sanromano: { image: require('@/assets/art/sanromano.jpg'), credit: 'Uccello, The Battle of San Romano' },
  starry: { image: require('@/assets/art/starry.jpg'), credit: 'Van Gogh, The Starry Night' },
  storm: { image: require('@/assets/art/storm.jpg'), credit: 'Rembrandt, The Storm on the Sea of Galilee' },
  tower: { image: require('@/assets/art/tower.jpg'), credit: 'Bruegel, The Tower of Babel' },
  desolation: { image: require('@/assets/art/desolation.jpg'), credit: 'Cole, The Course of Empire: Desolation (detail)' },
  lastwords: { image: require('@/assets/art/lastwords.jpg'), credit: 'Delacroix, Last Words of Marcus Aurelius (detail)' },
  airpump: { image: require('@/assets/art/airpump.jpg'), credit: 'Wright of Derby, An Experiment on a Bird in the Air Pump' },
  alps: { image: require('@/assets/art/alps.jpg'), credit: 'David, Napoleon at the Great St Bernard' },
  arcole: { image: require('@/assets/art/arcole.jpg'), credit: 'Gros, Bonaparte at the Bridge of Arcole' },
  coronation: { image: require('@/assets/art/coronation.jpg'), credit: 'David, The Coronation of Napoleon' },
  icebergs: { image: require('@/assets/art/icebergs.jpg'), credit: 'Church, The Icebergs' },
  kindred: { image: require('@/assets/art/kindred.jpg'), credit: 'Durand, Kindred Spirits' },
  nightmare: { image: require('@/assets/art/nightmare.jpg'), credit: 'Fuseli, The Nightmare' },
  oxbow: { image: require('@/assets/art/oxbow.jpg'), credit: 'Cole, The Oxbow' },
  sphinx: { image: require('@/assets/art/sphinx.jpg'), credit: 'Gérôme, Bonaparte before the Sphinx' },
  wanderer: { image: require('@/assets/art/wanderer.jpg'), credit: 'Friedrich, Wanderer above the Sea of Fog' },
} as const;
export type CoverArtKey = keyof typeof COVER_ART;

/** Famous books get the picture (and layout) that suits them best. First match wins. */
const BY_TITLE: [RegExp, CoverArtKey, CoverLayout?][] = [
  [/zarathust/i, 'wanderer', 'full'],
  [/birth of tragedy/i, 'bacchus', 'panel'],
  [/twilight|gotzen|götzen/i, 'abbey', 'full'],
  [/beyond good|jenseits/i, 'storm', 'full'],
  [/genealogy/i, 'pallas', 'frame'],
  [/joyful wisdom|gay science/i, 'chalk', 'panel'],
  [/dawn of day/i, 'moon', 'frame'],
  [/human, all|menschliches/i, 'icarus', 'panel'],
  [/wagner|antichrist/i, 'isle', 'full'],
  [/ecce homo/i, 'starry', 'frame'],
  [/will to power/i, 'sanromano', 'panel'],
  [/early greek/i, 'athens', 'panel'],
  [/practical reason/i, 'starry', 'full'],
  [/pure reason/i, 'tower', 'panel'],
  [/judgement|urteil|urthe/i, 'chalk', 'frame'],
  [/perpetual peace|ewigen/i, 'sabine', 'panel'],
  [/prolegomena/i, 'astronomer', 'frame'],
  [/world as will|welt als/i, 'isle', 'panel'],
  [/republic/i, 'athens', 'panel'],
  [/apology|crito|phaedo|last days/i, 'death', 'panel'],
  [/symposium|banquet/i, 'mosaic', 'frame'],
  [/phaedrus|charmides|lysis/i, 'primavera', 'panel'],
  [/critias|timaeus/i, 'storm', 'frame'],
  [/laws|statesman/i, 'goodgov', 'panel'],
  [/\bion\b|cratylus/i, 'homer', 'frame'],
  [/gorgias|protagoras|menexenus/i, 'pericles', 'panel'],
  [/poetic|art of poetry/i, 'parnassus', 'panel'],
  [/nicomachean|ethics of aristotle/i, 'aristotle', 'full'],
  [/politics|treatise on government/i, 'goodgov', 'panel'],
  [/athenian constitution/i, 'pericles', 'frame'],
  [/history of animals/i, 'icarus', 'frame'],
  [/anabasis/i, 'issus', 'full'],
  [/the prince|principe/i, 'sanromano', 'frame'],
  [/history of florence/i, 'primavera', 'panel'],
  [/mandragola/i, 'bacchus', 'frame'],
  [/livius|livy/i, 'horatii', 'panel'],
  [/second treatise/i, 'goodgov', 'frame'],
  [/humane? understanding/i, 'geographer', 'panel'],
  [/method|methode/i, 'geographer', 'full'],
  [/metaphysical meditations|meditations on first/i, 'meditation', 'full'],
];

const BY_AUTHOR: Record<string, CoverArtKey[]> = {
  plato: ['athens', 'mosaic', 'parnassus', 'death', 'pericles', 'homer', 'primavera', 'ceiling'],
  socrates: ['death', 'athens', 'mosaic'],
  aristotle: ['aristotle', 'athens', 'parnassus', 'astronomer', 'homer'],
  'marcus-aurelius': ['horatii', 'marcus', 'marcus', 'horatii'],
  seneca: ['horatii', 'sabine', 'meditation', 'melencolia'],
  epictetus: ['horatii', 'storm', 'meditation', 'marcus'],
  nietzsche: ['wanderer', 'abbey', 'storm', 'chalk', 'isle', 'moon', 'starry', 'monk', 'tower'],
  kant: ['moon', 'starry', 'astronomer', 'tower', 'chalk', 'monk', 'melencolia'],
  schopenhauer: ['isle', 'monk', 'abbey', 'melencolia', 'meditation', 'moon', 'icarus'],
  kierkegaard: ['monk', 'abbey'],
  spinoza: ['astronomer', 'geographer', 'meditation', 'tower', 'moon'],
  descartes: ['geographer', 'astronomer', 'meditation', 'melencolia'],
  locke: ['geographer', 'tower', 'goodgov'],
  machiavelli: ['sanromano', 'pallas', 'primavera', 'goodgov'],
  alexander: ['issus', 'darius', 'sabine', 'horatii', 'homer'],
  bacon: ['airpump', 'astronomer', 'geographer', 'tower'],
  napoleon: ['alps', 'sphinx', 'coronation', 'arcole', 'alps', 'sphinx', 'arcole'],
  emerson: ['kindred', 'oxbow', 'chalk', 'starry'],
  jung: ['nightmare', 'moon', 'isle'],
  wollstonecraft: ['icebergs', 'storm', 'sabine', 'moon'],
  diogenes: ['diogenes'],
  'lao-tzu': ['fankuan'],
  confucius: ['fankuan'],
};
// Thinkers whose traditions are better served by an ornament than by a European painting.
const MOTIF_AUTHORS: Record<string, CoverMotif> = { buddha: 'lotus', 'lao-tzu': 'wave', confucius: 'sun', 'al-ghazali': 'star', 'ibn-sina': 'star', 'ibn-rushd': 'star', 'marcus-aurelius': 'laurel', epictetus: 'laurel', seneca: 'column' };
const LAYOUTS: CoverLayout[] = ['panel', 'full', 'frame', 'motif', 'panel', 'frame', 'full'];

export type Cover = { layout: CoverLayout; art?: CoverArtKey; motif: CoverMotif; tone: number };

/** Covers chosen by hand. */
const BY_ID: Record<string, Cover> = {
  meditations: { layout: 'full', art: 'desolation', motif: 'laurel', tone: 1 },
  'the-essays-or-counsels-civil-and-moral-575': { layout: 'frame', art: 'geographer', motif: 'column', tone: 4 },
  'novum-organum-45988': { layout: 'full', art: 'airpump', motif: 'column', tone: 1 },
  'new-atlantis-2434': { layout: 'panel', art: 'storm', motif: 'wave', tone: 2 },
  'the-advancement-of-learning-5500': { layout: 'panel', art: 'astronomer', motif: 'column', tone: 5 },
  'napoleons-letters-to-josephine-37499': { layout: 'full', art: 'arcole', motif: 'laurel', tone: 6 },
  'napoleons-maxims-of-war-50750': { layout: 'full', art: 'alps', motif: 'laurel', tone: 1 },
  'nature-29433': { layout: 'full', art: 'kindred', motif: 'sun', tone: 2 },
  'essays-first-series-2944': { layout: 'panel', art: 'oxbow', motif: 'sun', tone: 3 },
  'psychology-of-the-unconscious-65903': { layout: 'full', art: 'nightmare', motif: 'star', tone: 1 },
  'collected-papers-on-analytical-psychology-48225': { layout: 'frame', art: 'isle', motif: 'star', tone: 5 },
  'a-vindication-of-the-rights-of-woman-3420': { layout: 'panel', art: 'sabine', motif: 'laurel', tone: 3 },
  'letters-written-in-sweden-norway-and-denmark-3529': { layout: 'full', art: 'icebergs', motif: 'wave', tone: 2 },
  'meditations-2680': { layout: 'panel', art: 'lastwords', motif: 'laurel', tone: 6 },
};

/** Place of each book among its own author's books, so neighbours on the shelf look different. */
const PLACE = new Map<string, number>();
const seen: Record<string, number> = {};
for (const b of BOOKS) {
  PLACE.set(b.id, seen[b.author] ?? 0);
  seen[b.author] = (seen[b.author] ?? 0) + 1;
}

const cache = new Map<string, Cover>();
export function coverFor(meta: BookMeta): Cover {
  const hit = BY_ID[meta.id] ?? cache.get(meta.id);
  if (hit) return hit;
  const n = PLACE.get(meta.id) ?? 0;
  const motif = MOTIF_AUTHORS[meta.author] ?? (n % 2 ? 'column' : 'laurel');
  const arts = BY_AUTHOR[meta.author];
  // The same work in several editions keeps its picture but changes layout.
  const famous = meta.author === 'marcus-aurelius' ? undefined : BY_TITLE.find(([re]) => re.test(meta.title));
  let cover: Cover;
  if (famous) {
    const repeat = BOOKS.filter((b) => b.author === meta.author && famous[0].test(b.title)).findIndex((b) => b.id === meta.id);
    const order: CoverLayout[] = [famous[2] ?? 'panel', 'frame', 'full', 'panel'];
    cover = { layout: repeat > 0 ? order[repeat % order.length] : order[0], art: famous[1], motif, tone: n };
  } else if (!arts) cover = { layout: 'motif', motif, tone: n };
  else {
    const layout = LAYOUTS[n % LAYOUTS.length];
    const useMotif = layout === 'motif' || (arts.length === 1 && n % 2 === 1);
    cover = useMotif ? { layout: 'motif', motif, tone: n } : { layout, art: arts[n % arts.length], motif, tone: n };
  }
  cache.set(meta.id, cover);
  return cover;
}

/** "Raphael, The School of Athens", or '' for ornament covers. */
export function coverCredit(id: string): string {
  const meta = BOOKS.find((b) => b.id === id);
  const art = meta ? coverFor(meta).art : undefined;
  return art ? COVER_ART[art].credit : '';
}
