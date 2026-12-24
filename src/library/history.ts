import { averageRatingOf, finishDates, type Book } from './book.ts'
import { readingDays } from './finish.ts'
import { readings, type Reading } from './month.ts'

/** One finished reading: a book read twice has two. */
export type HistoryEntry = Reading & { key: string; book: Book }

export type HistoryMonth = {
  /** "Diciembre 2026", or what is known of the date. */
  title: string
  entries: HistoryEntry[]
  /** As far as the books say how many they have. */
  pages: number
}

const MONTH_NAME = new Intl.DateTimeFormat('es-ES', { month: 'long' })
const DAY_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })

const yearOf = (reading: Reading) => (reading.finishedAt === null ? -Infinity : new Date(reading.finishedAt).getFullYear())

/** Readings finished in `year`, or all of them, the latest first; the vaguer the date, the later it goes. */
export function readingHistory(books: readonly Book[], year: number | null): HistoryEntry[] {
  return books
    .flatMap((book) =>
      readings(book)
        // The reading still open has no finish date; a book in Leídos without one was finished some day.
        .filter((r) => r.finishedAt !== null || book.shelf === 'read')
        .map((r, index) => ({ ...r, key: `${book.id}:${index}`, book })),
    )
    .filter((entry) => year === null || yearOf(entry) === year)
    .sort((a, b) => {
      const [first, second] = [yearOf(a), yearOf(b)]
      if (first !== second) return second > first ? 1 : -1
      return Number(a.finishedYearOnly ?? false) - Number(b.finishedYearOnly ?? false) || (b.finishedAt ?? 0) - (a.finishedAt ?? 0)
    })
}

/** The years with a finished reading, the latest first. */
export const historyYears = (books: readonly Book[]): number[] =>
  [...new Set(books.flatMap(finishDates).map((date) => new Date(date).getFullYear()))].sort((a, b) => b - a)

function monthTitle({ finishedAt, finishedYearOnly }: Reading): string {
  if (finishedAt === null) return 'Sin fecha'
  const year = new Date(finishedAt).getFullYear()
  if (finishedYearOnly) return `${year}, sin día exacto`
  const month = MONTH_NAME.format(finishedAt)
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${year}`
}

const pagesOf = (entries: readonly HistoryEntry[]) => entries.reduce((sum, { book }) => sum + (book.pageCount ?? 0), 0)

/** The timeline: entries already in order, parted by month. */
export function historyMonths(entries: readonly HistoryEntry[]): HistoryMonth[] {
  const months = new Map<string, HistoryEntry[]>()
  for (const entry of entries) {
    const title = monthTitle(entry)
    const month = months.get(title)
    if (month) month.push(entry)
    else months.set(title, [entry])
  }
  return [...months].map(([title, inside]) => ({ title, entries: inside, pages: pagesOf(inside) }))
}

/** Readings and their pages count every time; a book's rating counts once. */
export function historyBalance(entries: readonly HistoryEntry[]): { finished: number; pages: number; averageRating: number | null } {
  return {
    finished: entries.length,
    pages: pagesOf(entries),
    averageRating: averageRatingOf([...new Set(entries.map(({ book }) => book))]),
  }
}

/** "12 dic · 6 días"; null when the day is not known. */
export function finishLabel({ startedAt, finishedAt, finishedYearOnly }: Reading): string | null {
  if (finishedAt === null || finishedYearOnly) return null
  const day = DAY_FORMAT.format(finishedAt).replace('.', '')
  if (startedAt === null) return day
  const days = readingDays(startedAt, finishedAt)
  return `${day} · ${days === 1 ? '1 día' : `${days} días`}`
}
