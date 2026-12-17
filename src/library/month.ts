import { averageRatingOf, type Book, type PastRead } from './book.ts'

export type MonthSummary = {
  /** "diciembre" */
  month: string
  /** Books finished this month, the latest first; one read twice appears once. */
  books: Book[]
  /** Readings finished this month; those dated only by year cannot count. */
  finished: number
  /** Pages of those readings, as far as they are known. */
  pages: number
  averageRating: number | null
  started: number
  previousMonth: string
  /** Readings finished the month before. */
  previous: number
}

const MONTH_NAME = new Intl.DateTimeFormat('es-ES', { month: 'long' })

type Reading = Pick<PastRead, 'startedAt' | 'finishedYearOnly'> & { finishedAt: number | null }

/** Every time the book was read, the current one included. */
function readings(book: Book): Reading[] {
  const { startedAt, finishedAt, finishedYearOnly } = book
  return [...book.pastReads, { startedAt, finishedAt: book.shelf === 'read' ? finishedAt : null, ...(finishedYearOnly && { finishedYearOnly }) }]
}

/** What the reader did in the month of `now`, for Inicio. */
export function monthSummary(books: readonly Book[], now: number): MonthSummary {
  const today = new Date(now)
  const start = new Date(today.getFullYear(), today.getMonth(), 1).getTime()
  const end = new Date(today.getFullYear(), today.getMonth() + 1, 1).getTime()
  const previousStart = new Date(today.getFullYear(), today.getMonth() - 1, 1).getTime()

  const finishes = books.flatMap((book) =>
    readings(book).flatMap((r) => (r.finishedAt !== null && !r.finishedYearOnly ? [{ book, date: r.finishedAt }] : [])),
  )
  const finished = finishes.filter(({ date }) => date >= start && date < end).sort((a, b) => b.date - a.date)
  const unique = [...new Set(finished.map(({ book }) => book))]
  return {
    month: MONTH_NAME.format(start),
    books: unique,
    finished: finished.length,
    pages: finished.reduce((sum, { book }) => sum + (book.pageCount ?? 0), 0),
    averageRating: averageRatingOf(unique),
    started: books.flatMap(readings).filter((r) => r.startedAt !== null && r.startedAt >= start && r.startedAt < end).length,
    previousMonth: MONTH_NAME.format(previousStart),
    previous: finishes.filter(({ date }) => date >= previousStart && date < start).length,
  }
}
