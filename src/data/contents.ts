// A clean table of contents: tidies headings from the old printed editions and leaves out
// title-page and publisher lines, so the list only shows real sections.
import { pagesOf, type Book } from './books';

export type ContentsRow = { title: string; paragraph: number; page: number };

/** Words that stay small inside a title. */
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'is', 'nor', 'of', 'on', 'or', 'the', 'to', 'upon', 'with']);

/** Not a section: printer's lines, title-page lines, editorial furniture. */
const JUNK =
  /\b(street|row|london|edinburgh|new york|boston|toronto|leipzig|publishers?|published|press|printed|copyright|limited|ltd|foulis|murray|gutenberg|transcriber.?s?|errata|footnotes?|finis|the end( of.*)?|translated|translator|edited by|editor|author of|illustrations?|revised|rendering|edition|college|m\.a\.?|ph\.?d\.?|(table of )?contents)\b|^by\b|^\W*$|^\[.*\]$|^page \d|^\d{4}$/i;

/** "_THE FREE SPIRIT_[12].--ON MEN." → "The Free Spirit — On Men" */
export function cleanHeading(raw: string): string {
  const t = raw
    .replace(/\[\d*\]?/g, '')
    .replace(/[_*|\]�]/g, ' ')
    .replace(/\s*--+\s*/g, ' — ')
    .replace(/([.:])\s*—/g, ' —')
    .replace(/\s+/g, ' ')
    .replace(/[\s.:,;—-]+$/, '')
    .trim();
  const letters = t.replace(/[^\p{L}]/gu, '');
  const shouting = letters.length > 1 && letters === letters.toUpperCase();
  if (!shouting) return t.charAt(0).toUpperCase() + t.slice(1);
  let start = true;
  return t
    .split(' ')
    .map((w) => {
      const first = start;
      start = /[.:—]$/.test(w);
      if (/^[IVXLC]+[.:,]?$/.test(w)) return w;
      const low = w.toLowerCase();
      return !first && SMALL.has(low) ? low : low.replace(/\p{L}/u, (c) => c.toUpperCase());
    })
    .join(' ');
}

export const isJunkHeading = (h: string) => JUNK.test(h.replace(/[_*]/g, '').trim());

/** Every real section with its page. Books without any headings get a stop every ten pages. */
export function contentsOf(book: Book): ContentsRow[] {
  const { pageOf, total } = pagesOf(book);
  const rows: ContentsRow[] = [];
  const firstText = book.paragraphs.findIndex((b) => 'p' in b);
  book.paragraphs.forEach((b, i) => {
    if (!('h' in b) || isJunkHeading(b.h)) return;
    // Title-page lines: several headings in a row before any text.
    if (i < firstText - 1) return;
    const title = cleanHeading(b.h);
    // The same line twice in a row is the half-title repeating the title page.
    if (title.length < 1 || rows.at(-1)?.title === title) return;
    rows.push({ title, paragraph: i, page: pageOf[i] });
  });
  // The book's own printed list of contents: names in a run with no text between them, which come again
  // later as the real sections. Keep the real ones.
  const same = (t: string) => t.toLowerCase().replace(/^the /, '');
  const listed = (r: ContentsRow, n: number) => {
    const next = book.paragraphs[r.paragraph + 1];
    return next && 'h' in next && rows.slice(n + 1).some((x) => same(x.title) === same(r.title));
  };
  const real = rows.filter((r, n) => !listed(r, n));
  if (real.length >= 2) return real;
  const step = total > 400 ? 25 : total > 60 ? 10 : 5;
  const stops: ContentsRow[] = [];
  for (let page = 1; page <= total; page += step) {
    const paragraph = pageOf.findIndex((n) => n >= page);
    if (paragraph >= 0 && stops.at(-1)?.paragraph !== paragraph) stops.push({ title: page === 1 ? 'Beginning' : `From page ${pageOf[paragraph]}`, paragraph, page: pageOf[paragraph] });
  }
  return stops;
}
