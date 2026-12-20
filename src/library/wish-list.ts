import type { Book } from './book.ts'

/** The books of Por leer the reader has no copy of yet, by title. */
export const wishList = (books: readonly Book[]): Book[] =>
  books.filter((b) => b.shelf === 'want' && b.wanted).sort((a, b) => a.title.localeCompare(b.title, 'es'))

/**
 * The wish list as plain text, to paste in a chat or an email when someone asks what to give.
 * The ISBN goes along so a shop finds the very edition.
 */
export function wishListText(books: readonly Book[]): string {
  const lines = wishList(books).map((b) => {
    const by = b.authors.length > 0 ? ` — ${b.authors.join(', ')}` : ''
    const isbn = b.isbn ? `\n  ISBN ${b.isbn}` : ''
    return `• ${b.title}${by}${isbn}`
  })
  return ['Libros que me gustaría tener:', '', ...lines].join('\n')
}
