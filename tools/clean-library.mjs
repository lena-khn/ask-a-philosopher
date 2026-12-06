// Cleans the books already built (public/library and the bundled src/data/books) with clean-book.mjs:
// e-book notes, imprints, publishers' ads, indexes, printed contents lists and Jowett's introductions go.
// Updates paragraph counts and reading minutes in src/data/books/index.json and src/data/catalog.json.
//
//   node tools/clean-library.mjs [--dry] [--map out.json]
//
// --map writes, per changed book, the old paragraph index of each kept paragraph, so saved places,
// highlights and search passages can be moved to the new numbering.
import fs from 'node:fs';
import path from 'node:path';
import { cleanBook } from './clean-book.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const mapOut = args.includes('--map') ? args[args.indexOf('--map') + 1] : null;

const minutesOf = (paragraphs) => Math.max(1, Math.round(paragraphs.map((p) => p.p ?? p.h).join(' ').split(' ').length / 230));
const map = {};
const minutes = {};
const counts = {};
let changed = 0;
let removed = 0;

for (const dir of ['public/library', 'src/data/books']) {
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
    const file = path.join(dir, f);
    const book = JSON.parse(fs.readFileSync(file, 'utf8'));
    const { paragraphs, keep } = cleanBook(book.paragraphs, book);
    const same = JSON.stringify(paragraphs) === JSON.stringify(book.paragraphs);
    if (same) continue;
    changed++;
    removed += book.paragraphs.length - keep.length;
    const id = book.id ?? f.replace(/\.json$/, '');
    // The bundled copy and the library copy of a book are the same text: one map serves both.
    if (map[id] && JSON.stringify(map[id]) !== JSON.stringify(keep)) throw new Error(`${id}: copies differ`);
    map[id] = keep;
    minutes[id] = minutesOf(paragraphs);
    counts[id] = paragraphs.length;
    if (!dry) fs.writeFileSync(file, JSON.stringify({ ...book, ...(book.minutes ? { minutes: minutes[id] } : {}), paragraphs }));
  }
}

if (!dry) {
  const catFile = 'src/data/catalog.json';
  const catalog = JSON.parse(fs.readFileSync(catFile, 'utf8'));
  for (const c of catalog) if (minutes[c.id]) c.minutes = minutes[c.id];
  fs.writeFileSync(catFile, JSON.stringify(catalog));

  const idxFile = 'src/data/books/index.json';
  const index = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
  for (const b of index) {
    if (!counts[b.id]) continue;
    b.paragraphCount = counts[b.id];
    b.minutes = minutes[b.id];
  }
  fs.writeFileSync(idxFile, JSON.stringify(index, null, 2));
}
if (mapOut) fs.writeFileSync(mapOut, JSON.stringify(map));
console.log(`${dry ? '(dry run) ' : ''}${changed} files cleaned, ${removed} paragraphs removed, ${Object.keys(map).length} books`);
