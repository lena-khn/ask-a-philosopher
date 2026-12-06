// Builds the whole library: one JSON file per book (public/library/<id>.json, downloaded by the app
// when a book is opened) and a small catalogue bundled with the app (src/data/catalog.json).
//
// Usage: node tools/build-library.mjs "<path to 'ask a phillosopher  all texts'>"
//
// The Project Gutenberg header and licence are stripped, so the app must not mention Project
// Gutenberg for these texts. `pgId` is kept only as an internal reference.
import fs from 'node:fs';
import path from 'node:path';
import { cleanBook } from './clean-book.mjs';

const LIB = process.argv[2];
if (!LIB) throw new Error('Pass the library folder path');
const OUT = path.resolve('public/library');
fs.mkdirSync(OUT, { recursive: true });

// Folder → philosopher id (as used in the app) and who actually wrote the books.
const FOLDERS = {
  '01 Socrates (Plato and Xenophon)': { id: 'socrates', writtenBy: 'Xenophon' },
  '02 Plato': { id: 'plato' },
  '03 Aristotle': { id: 'aristotle' },
  '04 Marcus Aurelius': { id: 'marcus-aurelius' },
  '05 Seneca': { id: 'seneca' },
  '06 Epictetus': { id: 'epictetus', writtenBy: 'Arrian (recording Epictetus)' },
  '07 Friedrich Nietzsche': { id: 'nietzsche' },
  '08 Arthur Schopenhauer': { id: 'schopenhauer' },
  '09 Immanuel Kant': { id: 'kant' },
  '10 René Descartes': { id: 'descartes' },
  '11 Søren Kierkegaard': { id: 'kierkegaard' },
  '12 Confucius': { id: 'confucius' },
  '13 Lao Tzu': { id: 'lao-tzu' },
  '14 Gautama Buddha': { id: 'buddha' },
  '15 Ibn Sina': { id: 'ibn-sina' },
  '16 Al-Ghazali': { id: 'al-ghazali' },
  '17 Ibn Rushd': { id: 'ibn-rushd' },
  '18 Niccolò Machiavelli': { id: 'machiavelli' },
  '19 Miyamoto Musashi': { id: 'musashi' },
  '20 Alexander the Great (Arrian, Plutarch)': { id: 'alexander' },
  '21 Diogenes (Diogenes Laertius)': { id: 'diogenes', writtenBy: 'Diogenes Laertius' },
  '22 Epicurus': { id: 'epicurus', writtenBy: 'Diogenes Laertius' },
  '23 Baruch Spinoza': { id: 'spinoza' },
  '24 John Locke': { id: 'locke' },
  '25 Albert Camus': { id: 'camus' },
  '26 Francis Bacon': { id: 'bacon' },
  '27 Napoleon Bonaparte': { id: 'napoleon' },
  '28 Ralph Waldo Emerson': { id: 'emerson' },
  '29 Carl Jung': { id: 'jung' },
  '30 Mary Wollstonecraft': { id: 'wollstonecraft' },
};

// Xenophon wrote many non-philosophical works; keep only the ones about Socrates.
// Still in copyright where the app is sold: Jung died in 1961, so his works stay protected in the EU and UK
// until the end of 2031 (these 1915–16 translations are free only in the US). Chat only until then.
const PROTECTED = new Set([48225, 65903, 66041]);
// Left out of the library (6 Dec 2026), so search never takes other people's words for the philosopher's:
// anthologies of many writers (Harvard Classics essays under Kant, Davis's "Chinese Literature" under
// Confucius), Plutarch's Lives in full (dozens of other lives; only the Life of Alexander is kept, in
// tools/texts) and the children's retelling, and copies of books already here (Republic ×2, Long's
// Marcus Aurelius again, Joyful Wisdom again, Spinoza's Ethics in five parts besides the whole).
const LEFT_OUT = new Set([5637, 10056, 674, 14033, 14114, 14140, 44315, 2484, 150, 55201, 15877, 52124, 919, 920, 948, 971, 975]);
// Translators the file names leave out.
const TRANSLATORS = { 2680: 'Meric Casaubon' };
const SOCRATIC_XENOPHON = /^(The Apology|The Memorabilia|The Memorable Thoughts of Socrates|The Symposium|The Economist)/;
// Books already bundled in the app keep their short ids.
const BUNDLED = { 6920: 'meditations', 45109: 'enchiridion', 1656: 'apology', 2017: 'dhammapada', 216: 'tao-te-ching', 4363: 'beyond-good-and-evil' };
// Short display titles for well-known editions.
const TITLES = { 6920: 'Meditations', 45109: 'The Enchiridion', 1656: 'Apology', 2017: 'The Dhammapada', 216: 'Tao Te Ching', 4363: 'Beyond Good and Evil', 1171: "Xenophon's Apology of Socrates" };
// Plato's dialogues of Socrates' trial and death also appear on Socrates' page (the famous Apology is Plato's).
const ALSO_FEATURING = { 1656: ['socrates'], 13726: ['socrates'] };
const START_AT = { 6920: 'THE THOUGHTS OF MARCUS AURELIUS ANTONINUS.', 45109: 'THE ENCHIRIDION' };
// [first block, last block]: skips title pages, transcribers' notes and editors' prefaces and endnotes, so
// nobody else's words are taken for the author's (rule 4).
const RANGE = {
  2434: [6], 45988: [9], 5500: [16], 575: [15], 39862: [12], 2944: [5], 2945: [3], 29433: [11], 6312: [13], 12843: [63], 71393: [21], 69258: [23], 39827: [9],
  48225: [23], 65903: [172], 66041: [67], 50750: [14], 37499: [108, 2986], 53967: [41], 53968: [20], 53969: [17], 53970: [23], 50118: [7],
  3420: [33], 62757: [7], 3529: [18], 67466: [12], 134: [18], 16357: [7], 34413: [74],
  // Plato's Apology: starts at the speech itself, after Jowett's introduction.
  1656: [35],
};
const FURNITURE = /^(\*\s?)+$|^-{3,}$|^\[(Illustration|Picture)|^_?Published for Henry|^_To face p|^(Produced|Transcribed|E-text prepared) (by|from)|^\[?Transcriber/i;
const BACK_MATTER = /^(THE END|FINIS|END OF .{3,30}|INDEX( OF FIRST LINES)?|GLOSSARY|.?.?.?Transcriber.s notes?|APPENDIX TO ESSAYS)([ .:]|$)/i;
// Books whose section titles are not in capitals.
const EXTRA_HEADING = { 575: /^Of (?:[A-Z][\w,'’ ]{1,50})$/, 5500: /^THE (FIRST|SECOND) BOOK OF FRANCIS BACON/, 37499: /^No\. \d+\.$/, 66041: /^(A|The|Objections|Theory|Traumatic)[^.]{8,60}$/ };
const LANGS = { English: 'en', Greek: 'el', Latin: 'la', German: 'de', French: 'fr', Danish: 'da', Chinese: 'zh', Italian: 'it' };

const slug = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 50);

function strip(text) {
  const s = text.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
  const e = text.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i);
  const body = text.slice(s >= 0 ? text.indexOf('\n', s) + 1 : 0, e >= 0 ? e : undefined);
  return body.split('\n').filter((l) => !/gutenberg/i.test(l)).join('\n').replace(/\r/g, '');
}

function isHeading(p) {
  if (p.length > 70) return false;
  if (/^(BOOK|CHAPTER|PART|SECTION|LETTER|DIALOGUE)\b/i.test(p)) return true;
  if (/^[IVXLC]+\.?$/.test(p)) return true;
  const letters = p.replace(/[^A-Za-z]/g, '');
  return letters.length >= 3 && letters === letters.toUpperCase() && !/[,;:]$/.test(p);
}

const catalog = [];
const seen = new Set();
for (const [folder, meta] of Object.entries(FOLDERS)) {
  const dir = path.join(LIB, folder);
  if (!fs.existsSync(dir)) continue;
  for (const sub of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue;
    const langName = sub.name === 'English' ? 'English' : (sub.name.match(/\((.+)\)/)?.[1] ?? 'English');
    for (const f of fs.readdirSync(path.join(dir, sub.name))) {
      const m = f.match(/^(.*?)(?: - tr\. (.*?))? \[PG (\d+)\]\.txt$/);
      if (!m) continue;
      const [, rawTitle, fileTranslator, pg] = m;
      const pgId = Number(pg);
      const translator = TRANSLATORS[pgId] ?? fileTranslator;
      if (/An Index/i.test(rawTitle)) continue;
      if (PROTECTED.has(pgId) || LEFT_OUT.has(pgId)) continue;
      if (meta.id === 'socrates' && !SOCRATIC_XENOPHON.test(rawTitle)) continue;
      if (seen.has(pgId)) {
        // Same book in two folders (Diogenes Laertius for Diogenes and Epicurus): add the philosopher.
        const existing = catalog.find((c) => c.pgId === pgId);
        if (existing && !existing.featuring.includes(meta.id)) existing.featuring.push(meta.id);
        continue;
      }
      seen.add(pgId);
      const id = BUNDLED[pgId] ?? `${slug(rawTitle)}-${pgId}`;
      let writtenBy = meta.writtenBy;
      if (meta.id === 'alexander') writtenBy = /Plutarch/i.test(rawTitle) ? 'Plutarch' : 'Arrian';
      if (meta.id === 'napoleon' && /Conversations/i.test(rawTitle)) writtenBy = 'Emmanuel de Las Cases (recording Napoleon)';
      if (meta.id === 'napoleon' && /Appeal/i.test(rawTitle)) writtenBy = 'Napoleon and the Comte de Montholon';
      if (meta.id === 'epictetus' && /Enchiridion/i.test(rawTitle) && pgId === 45109) writtenBy = 'Arrian (recording Epictetus)';

      const body = strip(fs.readFileSync(path.join(dir, sub.name, f), 'utf8'));
      let blocks = body
        .split(/\n\s*\n/)
        .map((p) => p.split('\n').map((l) => l.trim()).join(' ').replace(/\s+/g, ' ').trim())
        .filter((p) => p && !/^\[Illustration[^\]]*\]$/i.test(p));
      if (START_AT[pgId]) blocks = blocks.slice(Math.max(0, blocks.indexOf(START_AT[pgId])));
      if (RANGE[pgId]) {
        blocks = blocks.slice(...RANGE[pgId]);
        // The book ends at THE END, FINIS, the index or the transcriber's notes.
        const last = blocks.findIndex((t, i) => i > blocks.length * 0.6 && BACK_MATTER.test(t));
        blocks = blocks.slice(0, last > 0 ? last : undefined).filter((t) => !FURNITURE.test(t));
      }
      // Ads, e-book notes, indexes and other text that is not the author's are taken out (clean-book.mjs).
      const { paragraphs } = cleanBook(
        blocks.map((t) => (isHeading(t) || EXTRA_HEADING[pgId]?.test(t) ? { h: t.length > 120 ? t.slice(0, t.indexOf(';') > 0 ? t.indexOf(';') : 120) : t } : { p: t })),
        { translator },
      );
      const words = paragraphs.map((p) => p.p ?? p.h).join(' ').split(' ').length;
      // Strip "Complete Works, Volume…" and any word left dangling ("The Genealogy of Morals The").
      const title = TITLES[pgId] ?? rawTitle.replace(/ Complete Works, Volume.*$/i, '').replace(/\s+/g, ' ').trim().replace(/\s+Complete?$/, '').replace(/\s+(The|A|An|And|Of)$/, '');
      const entry = {
        id,
        pgId,
        title,
        author: meta.id,
        featuring: [meta.id, ...(ALSO_FEATURING[pgId] ?? [])],
        writtenBy: writtenBy ?? null,
        translator: translator ?? null,
        language: LANGS[langName] ?? 'en',
        minutes: Math.max(1, Math.round(words / 230)),
        bundled: !!BUNDLED[pgId],
      };
      fs.writeFileSync(path.join(OUT, `${id}.json`), JSON.stringify({ ...entry, paragraphs }));
      catalog.push(entry);
    }
  }
}

// Texts we prepared ourselves (tools/texts): our own translations of public-domain originals whose
// printed English translations are still in copyright, and public-domain translations that are not
// on Project Gutenberg (typed up from scans). "# " lines are headings, every other line a paragraph.
const OWN_TRANSLATIONS = [
  { id: 'the-book-of-five-rings', file: 'the-book-of-five-rings.txt', title: 'The Book of Five Rings', author: 'musashi', translator: 'Ask a Philosopher (AI-assisted)' },
  // Collier's 1701 translation as revised by Alice Zimmern, from a scan of the 1887 printing.
  { id: 'meditations-collier', file: 'meditations-collier.txt', title: 'The Meditations of Marcus Aurelius', author: 'marcus-aurelius', translator: 'Jeremy Collier (revised by Alice Zimmern, 1887)' },
  // Plutarch's Life of Alexander alone, cut from the Dryden–Clough Lives (Project Gutenberg 674).
  { id: 'plutarch-life-of-alexander', file: 'plutarch-life-of-alexander.txt', title: 'Life of Alexander', author: 'alexander', writtenBy: 'Plutarch', translator: 'John Dryden (revised by Arthur Hugh Clough)' },
];
for (const o of OWN_TRANSLATIONS) {
  const paragraphs = fs
    .readFileSync(path.resolve('tools/texts', o.file), 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (l.startsWith('# ') ? { h: l.slice(2) } : { p: l }));
  const words = paragraphs.map((p) => p.p ?? p.h).join(' ').split(' ').length;
  const entry = { id: o.id, pgId: 0, title: o.title, author: o.author, featuring: [o.author], writtenBy: o.writtenBy ?? null, translator: o.translator, language: 'en', minutes: Math.max(1, Math.round(words / 230)), bundled: false };
  fs.writeFileSync(path.join(OUT, `${o.id}.json`), JSON.stringify({ ...entry, paragraphs }));
  catalog.push(entry);
}

catalog.sort((a, b) => (a.language === 'en' ? 0 : 1) - (b.language === 'en' ? 0 : 1) || a.author.localeCompare(b.author) || a.title.localeCompare(b.title));
fs.writeFileSync(path.resolve('src/data/catalog.json'), JSON.stringify(catalog));
const en = catalog.filter((c) => c.language === 'en').length;
console.log(`${catalog.length} books (${en} in English, ${catalog.length - en} in the original language)`);
