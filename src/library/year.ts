import type { Book } from './book.ts'
import { isMasterpiece } from './masterpieces.ts'
import { historyBalance, readingHistory } from './history.ts'

export type YearSummary = {
  finished: number
  pages: number
  averageRating: number | null
  /** Readings finished each month, January first; those dated only by year cannot count. */
  months: number[]
  /** The month with the most, 0 to 11; null when several share it. */
  bestMonth: number | null
  /** The best rated, up to five, masterpieces first. */
  favourites: Book[]
  longest: Book | null
  /** The author read the most; null when none was read twice, or several share it. */
  author: { name: string; books: number } | null
  daysRead: number
  longestStreak: number
}

const MAX_FAVOURITES = 5

/** The only place the largest number is at; null when it is shared or there is nothing. */
function onlyMax(counts: readonly number[]): number | null {
  const max = Math.max(0, ...counts)
  return max > 0 && counts.filter((n) => n === max).length === 1 ? counts.indexOf(max) : null
}

/** Days in a row, from sorted local dates ("2026-12-17"). */
export function longestRun(days: readonly string[]): number {
  let longest = 0
  let run = 0
  let previous = NaN
  for (const day of days) {
    // As UTC, so every day lasts the same.
    const date = Date.parse(`${day}T00:00:00Z`)
    run = date - previous === 86_400_000 ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = date
  }
  return longest
}

/** What the reader did in a year. */
export function yearSummary(books: readonly Book[], readDays: readonly string[], year: number): YearSummary {
  const entries = readingHistory(books, year)
  const read = [...new Set(entries.map(({ book }) => book))]
  const months = Array.from({ length: 12 }, () => 0)
  for (const { finishedAt, finishedYearOnly } of entries) {
    if (finishedAt === null || finishedYearOnly) continue
    const month = new Date(finishedAt).getMonth()
    months[month] = (months[month] ?? 0) + 1
  }
  const authors = new Map<string, number>()
  for (const { authors: [name] } of read) if (name) authors.set(name, (authors.get(name) ?? 0) + 1)
  const names = [...authors]
  const top = names[onlyMax(names.map(([, count]) => count)) ?? -1]
  const days = readDays.filter((day) => day.startsWith(`${year}-`)).sort()
  return {
    ...historyBalance(entries),
    months,
    bestMonth: onlyMax(months),
    favourites: read
      .filter((book) => book.rating !== null)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(isMasterpiece(b)) - Number(isMasterpiece(a)))
      .slice(0, MAX_FAVOURITES),
    longest: read.reduce<Book | null>((long, book) => ((book.pageCount ?? 0) > (long?.pageCount ?? 0) ? book : long), null),
    author: top && top[1] > 1 ? { name: top[0], books: top[1] } : null,
    daysRead: days.length,
    longestStreak: longestRun(days),
  }
}
