// Removes what is not the author's work from a book's paragraphs, so nobody else's words are read,
// searched or quoted as the author's (rule 4):
//   - e-book credits and notes ("Produced by…", transcriber's notes and corrections, scanning notes)
//   - printers' and publishers' lines (imprints, copyright notices, "All rights reserved")
//   - publishers' advertisements and price lists at the end of a book
//   - an index at the end, and a printed table of contents at the start (the app makes its own)
//   - in Jowett's Plato: his long introduction before each dialogue (the dialogue starts at its title,
//     just before "PERSONS OF THE DIALOGUE")
// Used by build-library.mjs when books are built, and by clean-library.mjs on the books already built.
//
// cleanBook(paragraphs, meta) → { paragraphs, keep } where keep[i] is the old index of new paragraph i.
// Only whole paragraphs are dropped, except a transcriber's remark inside a sentence, which is cut out.

const text = (p) => p.p ?? p.h ?? '';
const plain = (t) => t.replace(/[_=]/g, '');

// A whole paragraph that is an e-book or printer's note: [pattern, longest paragraph it may be].
const JUNK = [
  [/^(html (file|version) )?(produced|transcribed|prepared|digiti[sz]ed|scanned|converted|e-?text prepared|html version)\b[^.]{0,160}\bby\b/i, 400],
  [/^[\s[({=*●+|-]*transcriber[’']?s?\s+(note|notes|correction|corrections|errata|annotations)/i, 3000],
  [/^\[\w+\]\s*note added by (the )?transcriber|^the cover image was (created|produced|made)/i, 600],
  [/^copyright\.?$/i, 20],
  [/\b(online distributed proofreading|pgdp\.net|project gutenberg|internet archive|google books)\b/i, 600],
  [/\be-?texts?\b|\be-?books?\b/i, 400],
  [/\bth(is|e) e-?(text|book)\b|\binto an e-?text\b|\be-?text edition\b/i, 2500],
  [/^note: the tonic system has been changed|τονικό σύστημα|^σημείωση:/i, 800],
  [/^\[?\s*anmerkungen zur transkription/i, 200],
  [/^\+-{5,}|^\|[^|]*\|$/, 3000],
  [/^(copyright(ed)?|©)\b.{0,120}\d{4}/i, 200],
  [/\ball rights reserved\b/i, 200],
  [/^(printed|first published|reprinted)\s+(in|by|at|for)?\b/i, 200],
  [/^(london|new york|boston|oxford|chicago|edinburgh|philadelphia|cambridge|glasgow|leipzig)\b.{0,140}\b(printed|press|publishers?|& co\b|company|sons|limited|ltd)\b/i, 220],
  [/^\[?(illustration|frontispiece)\b/i, 200],
  [/^(the )?[a-z' .&-]{2,40} press\b.{0,80}\b(co\.|limited|ltd|lane|street|printers?)\b/i, 160],
];
export const isJunk = (t) => {
  const s = plain(t);
  return JUNK.some(([re, max]) => s.length < max && re.test(s));
};

// What a transcriber's or editor's note about the e-text says (it follows a "Transcriber's note:" line).
const NOTE_BODY =
  /\b(italics?|italicized|underscores?|bold|small caps|spelling|hyphenation|typographical|printer[’']?s errors?|misprints?|footnotes? (have|has) been|original (spelling|book|text|edition)|(has|have) been (corrected|retained|preserved|moved|added|created|inserted|transferred)|table of contents (is|has been|was)|silently corrected|changes made to the text|was produced by|druckfehler|im original|schreibweise)\b/i;
const NOTE_START = /^[\s[({=*]*(transcriber[’']?s?\s+notes?\b|note:|anmerkungen zur transkription\b)/i;

// Signs of a publisher's advertisement or price list.
const AD =
  /\(LLA \d+\)|\b\d{1,2}s\.\s?(\d{1,2}d\.)?(\s+(net|each)\b|\s*$|\s*[;,)])|\bnet each\b|\bprospectus(es)?\b|\bcloth,?\s+(crown|demy|8vo|extra)|\b(extra |demy |imperial |post )?crown 8vo\b|\bfcap\.? 8vo\b|\buniform with this\b|\bnow ready\b|\blibrary of liberal arts\b|\bper vol(ume)?\.?\b|\brupees?\b|\bannas\b|\bpost free\b|\bpreliminary announcements\b|\bthe manager, the college\b|\bcomplete catalogue sent\b/i;
const TAIL_HEAD = /^\[?\s*(anmerkungen zur transkription|advertisements?|catalogue|list of .{0,40}(books|works|publications)|transcriber[’']?s? (notes?|corrections)|errata|corrigenda)\.?:?$/i;
const INDEX_HEAD = /^(general )?index\.?$|^index of /i;
const CONTENTS_HEAD = /^(table of )?contents\.?$/i;
const END_MARK = /^(the end|finis|it is ended|end of (the |vol)).{0,60}$/i;

// (A footnote may give a price in shillings: that is the book's own text, not an advertisement.)
const isAd = (t) => !/^\s*\[\d+\]/.test(t) && AD.test(plain(t));
const capsy = (t) => {
  const letters = t.replace(/[^A-Za-z]/g, '');
  return letters.length > 0 && letters.replace(/[^A-Z]/g, '').length / letters.length >= 0.7;
};

const norm = (t) =>
  t
    .toLowerCase()
    .replace(/[\s.·…_*-]+\d+\s*$/, '') // page numbers after dot leaders
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^the /, '')
    .trim();

export function cleanBook(paragraphs, meta = {}) {
  const n = paragraphs.length;
  const drop = new Array(n).fill(false);
  let start = 0;
  let end = n; // exclusive

  // Jowett's introduction to a dialogue.
  if (/jowett/i.test(meta.translator ?? '')) {
    const persons = paragraphs.findIndex((p, i) => i < n * 0.75 && /^persons of the dialogue/i.test(text(p)));
    const intro = paragraphs.findIndex((p, i) => i < persons && /^introduction/i.test(text(p)));
    if (persons > 0 && intro >= 0) start = 'h' in paragraphs[persons - 1] ? persons - 1 : persons;
  }

  // Publishers' advertisements or transcriber's notes at the end. (Some publishers' catalogues are
  // nearly half the volume, so look from halfway.)
  for (let i = Math.floor(n * 0.5); i < end; i++) {
    const t = text(paragraphs[i]);
    if (!(TAIL_HEAD.test(t.trim()) || isAd(t) || (isJunk(t) && /transcriber|errata|corrections|transkription/i.test(t)))) continue;
    // Most of what follows must look like it too (or be short), or it is a mention in the text;
    // further from the end, a good share of it must plainly be ads or notes.
    const rest = paragraphs.slice(i, end).map(text);
    const ads = rest.filter((r) => isAd(r) || isJunk(r) || TAIL_HEAD.test(r.trim())).length;
    const like = rest.filter((r) => isAd(r) || isJunk(r) || TAIL_HEAD.test(r.trim()) || r.length < 160).length;
    if (like / rest.length < 0.6 || (i < n * 0.75 && ads / rest.length < 0.3)) continue;
    end = i;
    // The book's own last words ("THE END", "FINIS") shortly before: everything after them goes.
    for (let k = i - 1; k >= Math.max(start, i - 40); k--) {
      const s = text(paragraphs[k]).trim();
      if (END_MARK.test(s)) {
        end = k + 1;
        break;
      }
      if (s.length > 300 && !isAd(s)) break; // reached the book's text
    }
    // Otherwise a series title or "By AUTHOR" line just above the list belongs to it.
    while (end > start + 1) {
      const s = text(paragraphs[end - 1]).trim();
      if (END_MARK.test(s) || /^[[\d]/.test(s)) break;
      if (!(isAd(s) || isJunk(s) || (s.length < 90 && capsy(s)))) break;
      end--;
    }
    break;
  }
  // An index at the end.
  for (let i = Math.floor(n * 0.6); i < end; i++) {
    if (!INDEX_HEAD.test(text(paragraphs[i]).trim())) continue;
    const rest = paragraphs.slice(i + 1, end).map(text);
    const entries = rest.filter((r) => /\d/.test(r) && /,/.test(r)).length;
    if (rest.length >= 5 && entries / rest.length >= (i < n * 0.85 ? 0.7 : 0.5)) {
      end = i;
      break;
    }
  }

  // A printed table of contents near the start. Its entries are short lines (or one run-on list), and
  // it ends where the book itself begins: at a heading the list already named. Only if that is found
  // is the list dropped, so a real heading is never mistaken for an entry.
  const head = Math.min(end, start + Math.max(20, Math.floor((end - start) * 0.15)));
  for (let i = start; i < head; i++) {
    if (!CONTENTS_HEAD.test(text(paragraphs[i]).trim())) continue;
    const seen = [];
    for (let j = i + 1; j < Math.min(end, i + 120); j++) {
      const t = text(paragraphs[j]).trim();
      const listy = t.length < 160 || capsy(t) || (t.match(/\b[IVXL]+\.\s/g) ?? []).length >= 3;
      if (!listy) break;
      const k = norm(t);
      if (!k) continue;
      const again = seen.slice(0, 3).some((s) => s === k || s.startsWith(k + ' ') || k.startsWith(s + ' '));
      if (again && seen.length >= 2) {
        for (let m = i; m < j; m++) drop[m] = true;
        break;
      }
      seen.push(k);
    }
    break;
  }

  // E-book and printer's notes anywhere, with the body of a transcriber's note near the start.
  for (let i = start; i < end; i++) {
    const t = text(paragraphs[i]);
    if (isJunk(t)) drop[i] = true;
  }
  for (let i = start; i < Math.min(end, start + 40); i++) {
    const t = text(paragraphs[i]).trim();
    if (!NOTE_START.test(plain(t)) || !(drop[i] || NOTE_BODY.test(t))) continue;
    drop[i] = true;
    for (let j = i + 1; j < end; j++) {
      const s = text(paragraphs[j]);
      if ('h' in paragraphs[j] || s.length > 1500 || !(NOTE_BODY.test(s) || isJunk(s) || /^\s*\*?\s*$/.test(s))) break;
      drop[j] = true;
    }
  }

  const keep = [];
  for (let i = start; i < end; i++) if (!drop[i]) keep.push(i);
  // A transcriber's remark inside the author's sentence: "[Transcriber's note: of?]".
  const out = keep.map((i) => {
    const p = paragraphs[i];
    if (!('p' in p) || !/transcriber/i.test(p.p)) return p;
    return { ...p, p: p.p.replace(/\s*\[transcriber[’']?s? note:[^\]]{0,300}\]/gi, '') };
  });
  return { paragraphs: out, keep };
}
