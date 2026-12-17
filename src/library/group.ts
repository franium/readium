import { normalizeKey, type Book } from './book.ts'

/** "5 libros", with a no-break space: the number never ends a line alone. */
export const bookCount = (n: number) => (n === 1 ? '1\u00a0libro' : `${n}\u00a0libros`)

/** The author every book shares; null when none of them says who wrote it. */
export function groupAuthor(books: readonly Book[]): string | null {
  const [first, ...rest] = books.filter((b) => b.authors.length > 0)
  if (!first) return null
  const shared = first.authors.find((author) =>
    rest.every((b) => b.authors.some((other) => normalizeKey(other) === normalizeKey(author))),
  )
  return shared ?? 'Varios autores'
}

/** What the card of a series or a collection says about its books. */
export function groupSummary(books: readonly Book[]): { detail: string; read: number; total: number } {
  return {
    detail: [groupAuthor(books), bookCount(books.length)].filter(Boolean).join(' · '),
    read: books.filter((b) => b.shelf === 'read').length,
    total: books.length,
  }
}

const NUMBER_FORMAT = new Intl.NumberFormat('es-ES', { useGrouping: true })

/** "4 libros · 2.456 páginas en total", as far as the pages are known. */
export function groupSize(books: readonly Book[]): string {
  const pages = books.reduce((sum, b) => sum + (b.pageCount ?? 0), 0)
  if (pages === 0) return bookCount(books.length)
  const total = NUMBER_FORMAT.format(pages)
  return `${bookCount(books.length)} · ${books.every((b) => b.pageCount) ? `${total} páginas en total` : `más de ${total} páginas`}`
}

/** The book to go on with, of some in order: the one being read, else the first on Por leer. */
export function nextInGroup(books: readonly Book[]): { book: Book; started: boolean } | null {
  const book = books.find((b) => b.shelf === 'reading') ?? books.find((b) => b.shelf === 'want')
  return book ? { book, started: books.some((b) => b.shelf === 'reading' || b.shelf === 'read') } : null
}
