// Loads philosophers, books and passages into Supabase so the chat server can search them.
// Run once (and again when books change):
//   SUPABASE_SECRET_KEY=sb_secret_... node --env-file=.env tools/upload-passages.mjs
// The secret key is only used on this computer; never put it in the app or in .env committed to git.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error('Set EXPO_PUBLIC_SUPABASE_URL (in .env) and SUPABASE_SECRET_KEY (in your shell).');
const db = createClient(url, key, { auth: { persistSession: false } });

// Every philosopher that has books in the catalogue.
const catalog = JSON.parse(fs.readFileSync(path.resolve('src/data/catalog.json'), 'utf8'));
const FREE = new Set(['socrates', 'plato', 'aristotle', 'alexander', 'epictetus', 'marcus-aurelius', 'seneca', 'nietzsche', 'buddha', 'ibn-sina']);
const ids = [...new Set(catalog.flatMap((b) => b.featuring))];
const PHILOSOPHERS = ids.map((id, i) => ({ id, name: id, is_free: FREE.has(id), sort: i }));

// English books only: they are what the AI searches and quotes.
const dir = path.resolve('public/library');
const index = catalog.filter((b) => b.language === 'en');

const { error: e1 } = await db.from('philosophers').upsert(PHILOSOPHERS);
if (e1) throw e1;

for (const b of index) {
  const book = JSON.parse(fs.readFileSync(path.join(dir, `${b.id}.json`), 'utf8'));
  // Socrates speaks through Plato's Apology too.
  const { error: e2 } = await db.from('books').upsert({ id: b.id, philosopher_id: b.author, title: b.title, translator: b.translator, language: b.language, pg_id: b.pgId });
  if (e2) throw e2;
  await db.from('passages').delete().eq('book_id', b.id);
  let section = null;
  const rows = [];
  book.paragraphs.forEach((p, i) => {
    if (p.h) section = p.h.replace(/\.$/, '');
    else if (p.p.length > 40) rows.push({ book_id: b.id, paragraph: i, section, content: p.p });
  });
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from('passages').insert(rows.slice(i, i + 200));
    if (error) throw error;
  }
  console.log(`${b.id}: ${rows.length} passages`);
}
console.log('Done.');
