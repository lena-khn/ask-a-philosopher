// Thinkers whose books are still in copyright where the app is sold. Their books aren't in the
// library: the philosopher talks about their ideas (marked as documented teaching), and the
// philosopher page points to where the books can be found, borrowed or bought.
export type OutsideBook = { title: string; note?: string };

export const PROTECTED_BOOKS: Record<string, { why: string; books: OutsideBook[] }> = {
  camus: {
    why: 'Camus’s books are still in copyright (until 2031 in most countries), so they can’t be included here. Camus still talks with you about these ideas; answers are marked as documented teaching.',
    books: [{ title: 'The Myth of Sisyphus' }, { title: 'The Stranger' }, { title: 'The Plague' }, { title: 'The Rebel' }],
  },
  musashi: {
    why: 'The Book of Five Rings above is a new translation made for this app, with the help of AI, from Musashi’s own text of 1645. The well-known printed translations are still in copyright; find them, and his last precepts, here.',
    books: [{ title: 'The Book of Five Rings', note: 'printed translations' }, { title: 'The Way of Walking Alone', note: 'Dokkōdō' }],
  },
  jung: {
    why: 'Jung’s books are still in copyright in Europe and the UK (until 2032), so they can’t be included here. Jung still talks with you about these ideas; answers are marked as documented teaching.',
    books: [{ title: 'Modern Man in Search of a Soul' }, { title: 'Man and His Symbols' }, { title: 'The Archetypes and the Collective Unconscious' }, { title: 'Memories, Dreams, Reflections', note: 'recorded by Aniela Jaffé' }],
  },
};

/** A search on Open Library (a non-profit library catalogue): borrow, or find where to buy. */
export const findBookUrl = (title: string, author: string) =>
  `https://openlibrary.org/search?q=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}`;
