import type { Book } from './book.ts'

/** What a book has to be rated to be more than that. */
export const MASTERPIECE_RATING = 5

/** The mark means nothing under five stars, wherever the lower rating came from. */
export const isMasterpiece = ({ masterpiece, rating }: Pick<Partial<Book>, 'masterpiece' | 'rating'>): boolean =>
  masterpiece === true && rating === MASTERPIECE_RATING

/** The latest finished first; those with no date, at the end. */
export const masterpieces = (books: readonly Book[]): Book[] =>
  books.filter(isMasterpiece).sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0) || a.title.localeCompare(b.title, 'es'))
