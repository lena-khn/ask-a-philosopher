// Builds the bundled starter books from the public-domain library folder.
// Usage: node tools/build-books.mjs "<path to 'ask a phillosopher  all texts'>"
//
// The Project Gutenberg header and licence are stripped, so (per the PG licence)
// the app must not mention Project Gutenberg for these texts. `pgId` is kept only
// as an internal reference and is never shown in the UI.
import fs from 'node:fs';
import path from 'node:path';
import { cleanBook } from './clean-book.mjs';

const LIB = process.argv[2];
if (!LIB) throw new Error('Pass the library folder path');
const OUT = path.resolve('src/data/books');
fs.mkdirSync(OUT, { recursive: true });

const BOOKS = [
  { id: 'meditations', pgId: 6920, title: 'Meditations', author: 'marcus-aurelius', translator: 'George Long', year: '1862', startAt: 'THE THOUGHTS OF MARCUS AURELIUS ANTONINUS.' },
  { id: 'enchiridion', pgId: 45109, title: 'The Enchiridion', author: 'epictetus', translator: 'Thomas Wentworth Higginson', year: '1865', startAt: 'THE ENCHIRIDION' },
  { id: 'apology', pgId: 1656, title: 'Apology', author: 'plato', translator: 'Benjamin Jowett', year: '1871' },
  { id: 'dhammapada', pgId: 2017, title: 'The Dhammapada', author: 'buddha', translator: 'F. Max Müller', year: '1881' },
  { id: 'tao-te-ching', pgId: 216, title: 'Tao Te Ching', author: 'lao-tzu', translator: 'James Legge', year: '1891' },
  { id: 'beyond-good-and-evil', pgId: 4363, title: 'Beyond Good and Evil', author: 'nietzsche', translator: 'Helen Zimmern', year: '1906' },
];

function findFile(dir, pgId) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      const r = findFile(p, pgId);
      if (r) return r;
    } else if (e.name.endsWith(`[PG ${pgId}].txt`)) return p;
  }
  return null;
}

function strip(text) {
  const s = text.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
  const e = text.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i);
  let body = text.slice(s >= 0 ? text.indexOf('\n', s) + 1 : 0, e >= 0 ? e : undefined);
  // drop any remaining lines that mention Project Gutenberg (transcriber/producer notes)
  body = body.split('\n').filter((l) => !/gutenberg/i.test(l)).join('\n');
  return body.replace(/\r/g, '');
}

function isHeading(p) {
  if (p.length > 70) return false;
  if (/^(BOOK|CHAPTER|PART|SECTION)\b/i.test(p)) return true;
  if (/^[IVXLC]+\.?$/.test(p)) return true;
  const letters = p.replace(/[^A-Za-z]/g, '');
  return letters.length >= 3 && letters === letters.toUpperCase() && !/[,;:]$/.test(p);
}

const index = [];
for (const b of BOOKS) {
  const file = findFile(LIB, b.pgId);
  if (!file) throw new Error(`Missing PG ${b.pgId}`);
  const body = strip(fs.readFileSync(file, 'utf8'));
  const blocks = body
    .split(/\n\s*\n/)
    .map((p) => p.split('\n').map((l) => l.trim()).join(' ').replace(/\s+/g, ' ').trim())
    .filter((p) => p && !/^\[Illustration[^\]]*\]$/i.test(p));
  // startAt skips front matter (e.g. the 1948 introduction in the Enchiridion edition)
  const from = b.startAt ? blocks.indexOf(b.startAt) : 0;
  if (from < 0) throw new Error(`startAt not found in ${b.id}`);
  // Ads, e-book notes and other text that is not the author's are taken out (clean-book.mjs).
  const { paragraphs } = cleanBook(blocks.slice(from).map((t) => (isHeading(t) ? { h: t } : { p: t })), b);
  const words = paragraphs.map((p) => p.p ?? p.h).join(' ').split(' ').length;
  const { startAt, ...meta } = b;
  const data = { ...meta, paragraphs };
  fs.writeFileSync(path.join(OUT, `${b.id}.json`), JSON.stringify(data));
  index.push({ ...meta, paragraphCount: paragraphs.length, minutes: Math.round(words / 230) });
  console.log(`${b.id}: ${paragraphs.length} paragraphs, ~${Math.round(words / 230)} min`);
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 2));
