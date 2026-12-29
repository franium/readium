import type { Book } from './book.ts'
import { pagesByDay } from './cheers.ts'
import { dayKey } from './month.ts'

/** 0 not read; 1 to 3, from few pages to many. */
export type DayLevel = 0 | 1 | 2 | 3

export type YearDays = {
  /** The days of each month, January first; null for those still to come. */
  months: (DayLevel | null)[][]
  read: number
  /** Whether some day was read more than others, as far as the pages noted tell. */
  shaded: boolean
}

/** A good part of a usual day either way still looks like one. */
const LITTLE = 0.67
const MUCH = 1.5

function median(counts: readonly number[]): number {
  const sorted = [...counts].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/** The year day by day: which were read, and how much next to the reader's own usual day. */
export function yearDays(books: readonly Book[], readDays: readonly string[], year: number, now: number): YearDays {
  const pages = new Map([...pagesByDay(books)].filter(([day]) => day.startsWith(`${year}-`)))
  const marked = new Set(readDays)
  const usual = median([...pages.values()])
  const today = dayKey(now)
  let read = 0
  const seen = new Set<DayLevel>()
  const months = Array.from({ length: 12 }, (_, month) =>
    Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index): DayLevel | null => {
      const day = dayKey(new Date(year, month, index + 1, 12).getTime())
      if (day > today) return null
      const count = pages.get(day)
      if (count === undefined && !marked.has(day)) return 0
      read += 1
      // Marked with no pages noted: read, nobody knows how much.
      const level = count === undefined ? 2 : count < usual * LITTLE ? 1 : count > usual * MUCH ? 3 : 2
      seen.add(level)
      return level
    }),
  )
  return { months, read, shaded: seen.size > 1 }
}
