import { averageRatingOf, finishDates, type Book, type BookFormat } from './book.ts'
import { readingDays } from './finish.ts'
import { TOPIC_LABEL, type Topic } from './topics.ts'

const DAY_MS = 86_400_000
/** The days the pace is told over, at most. */
export const PACE_DAYS = 30
const TOP = 5

export type YearCount = { year: number; books: number; pages: number }

export type ReaderStats = {
  /** Every year with a finished reading, the latest first. */
  years: YearCount[]
  topics: { topic: Topic; label: string; books: number }[]
  authors: { name: string; books: number }[]
  formats: Partial<Record<BookFormat, number>>
  averageRating: number | null
  /** Pages a day over the last days, as far as pages were noted; null without any. */
  pagesPerDay: number | null
  /** The days that pace is over: fewer than PACE_DAYS for who began to note pages later than that. */
  paceDays: number
  /** Days it takes, half of the books with known dates take less. */
  medianDays: number | null
}

/** Days from the first page known to be noted, or the start of that reading, to today, both included. */
function daysNoting(books: readonly Book[], now: number): number {
  const first = Math.min(
    ...books.flatMap(({ pageLog, startedAt }) => {
      if (!pageLog?.length) return []
      return [...pageLog.map(({ at }) => at), ...(startedAt === null ? [] : [startedAt])]
    }),
  )
  return first === Infinity || first > now ? PACE_DAYS : Math.min(PACE_DAYS, readingDays(first, now + DAY_MS))
}

const top = <K>(counts: Map<K, number>) =>
  [...counts].sort((a, b) => b[1] - a[1]).slice(0, TOP)

const add = <K>(counts: Map<K, number>, key: K, n = 1) => counts.set(key, (counts.get(key) ?? 0) + n)

/** All-time figures of the books read, for the statistics page. */
export function readerStatistics(books: readonly Book[], now: number): ReaderStats {
  const read = books.filter((b) => finishDates(b).length > 0 || b.shelf === 'read')
  const years = new Map<number, YearCount>()
  const durations: number[] = []
  for (const book of books) {
    for (const date of finishDates(book)) {
      const year = new Date(date).getFullYear()
      const count = years.get(year) ?? { year, books: 0, pages: 0 }
      years.set(year, { year, books: count.books + 1, pages: count.pages + (book.pageCount ?? 0) })
    }
    const past = book.pastReads.flatMap(({ startedAt, finishedAt, finishedYearOnly }) => (startedAt !== null && !finishedYearOnly ? [finishedAt - startedAt] : []))
    const current = book.shelf === 'read' && book.startedAt !== null && book.finishedAt !== null && !book.finishedYearOnly ? [book.finishedAt - book.startedAt] : []
    durations.push(...[...past, ...current].map((ms) => Math.max(1, Math.round(ms / DAY_MS))))
  }
  const topics = new Map<Topic, number>()
  const authors = new Map<string, number>()
  const formats: Partial<Record<BookFormat, number>> = {}
  for (const book of read) {
    for (const topic of book.topics ?? []) add(topics, topic)
    const author = book.authors[0]
    if (author) add(authors, author)
    if (book.format) formats[book.format] = (formats[book.format] ?? 0) + 1
  }
  const since = now - PACE_DAYS * DAY_MS
  const paceDays = daysNoting(books, now)
  const noted = books.flatMap((b) => b.pageLog ?? []).filter(({ at }) => at >= since).reduce((sum, { from, to }) => sum + Math.max(0, to - from), 0)
  const sorted = [...durations].sort((a, b) => a - b)
  return {
    years: [...years.values()].sort((a, b) => b.year - a.year),
    topics: top(topics).map(([topic, n]) => ({ topic, label: TOPIC_LABEL[topic], books: n })),
    authors: top(authors).filter(([, n]) => n > 1).map(([name, n]) => ({ name, books: n })),
    formats,
    averageRating: averageRatingOf(read),
    pagesPerDay: noted > 0 ? Math.round(noted / paceDays) : null,
    paceDays,
    medianDays: sorted.length === 0 ? null : (sorted[Math.floor((sorted.length - 1) / 2)] ?? null),
  }
}
