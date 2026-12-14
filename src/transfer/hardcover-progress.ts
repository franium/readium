import type { Book } from '../library/book.ts'

/** A book the user is reading in Hardcover: the ISBN-13s of its editions, the page reached and that edition's length. */
export type HardcoverReading = { isbns: string[]; page: number; pages: number | null }

export type ProgressUpdate = { id: string; page: number }

/** Hardcover's page, on the Readium book's scale when both editions have a known length. */
function pageFor(book: Book, reading: HardcoverReading): number {
  const scaled =
    book.pageCount && reading.pages && reading.pages !== book.pageCount
      ? Math.round((reading.page * book.pageCount) / reading.pages)
      : reading.page
  return book.pageCount ? Math.min(scaled, book.pageCount) : scaled
}

/**
 * Pages to move forward with what the user read elsewhere (Readest syncs to Hardcover).
 * Only books already on the reading shelf, matched by ISBN; progress never goes backwards.
 */
export function planProgressUpdates(books: readonly Book[], readings: readonly HardcoverReading[]): ProgressUpdate[] {
  const updates: ProgressUpdate[] = []
  for (const book of books) {
    if (book.shelf !== 'reading' || !book.isbn) continue
    const isbn = book.isbn
    const page = readings
      .filter((reading) => reading.page > 0 && reading.isbns.includes(isbn))
      .reduce((furthest, reading) => Math.max(furthest, pageFor(book, reading)), 0)
    if (page > (book.currentPage ?? 0)) updates.push({ id: book.id, page })
  }
  return updates
}
