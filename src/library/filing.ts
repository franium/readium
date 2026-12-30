import { FORMAT_LABEL, type Book } from './book.ts'

const oneOrCount = (names: readonly string[], many: string) => (names.length > 1 ? `${names.length}\u00a0${many}` : names[0])

/** How a book is filed, in one line: series, collections and copy. Null when nothing is. */
export function filingSummary(book: Pick<Book, 'series' | 'format'>, collections: readonly string[]): string | null {
  const parts = [
    book.series?.name,
    oneOrCount(collections, 'colecciones'),
    book.format && FORMAT_LABEL[book.format],
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}
