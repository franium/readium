import type { Book } from './book.ts'

const DAY_MS = 86_400_000
/** Only the latest days count: a book picked up again is read at today's pace, not at last summer's. */
const WINDOW_DAYS = 14
/** A longer silence between two notes is a book left aside, not a slow one. */
const PAUSE_DAYS = 30
/** Further away than this, a date says nothing. */
const MAX_DAYS = 365

/** Noon of the day, so that days can be counted whatever the clocks do. */
const noon = (time: number, offset = 0) => {
  const date = new Date(time)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12).getTime()
}

/**
 * The day the book will be finished at the pace of the last two weeks; null when there is not
 * enough to go by. The days without reading count too: they will come again.
 */
export function finishForecast(book: Book, now: number): number | null {
  if (book.shelf !== 'reading' || !book.pageCount || book.currentPage === null) return null
  const left = book.pageCount - book.currentPage
  const notes = (book.pageLog ?? []).filter(({ at }) => at >= (book.startedAt ?? 0))
  const recent = notes.findIndex(({ at }) => now - at <= WINDOW_DAYS * DAY_MS)
  const first = notes[recent]
  if (left <= 0 || !first) return null
  const before = notes[recent - 1]
  // Where the pace is measured from: the last note before those days, or the start of the book.
  const paused = before !== undefined && first.at - before.at > PAUSE_DAYS * DAY_MS
  const from = before ? { at: paused ? now - WINDOW_DAYS * DAY_MS : before.at, page: before.to } : { at: book.startedAt ?? first.at, page: first.from }
  const days = Math.round((noon(now) - noon(from.at)) / DAY_MS)
  const pages = book.currentPage - from.page
  // One sitting is not a pace.
  if (days < 1 || pages <= 0) return null
  const daysLeft = Math.ceil(left / (pages / days))
  return daysLeft > MAX_DAYS ? null : noon(now, daysLeft)
}

const DATE = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' })

/** "A este ritmo, lo terminas hacia el 28 de diciembre." */
export function forecastLine(book: Book, now: number): string | null {
  const date = finishForecast(book, now)
  if (date === null) return null
  return `A este ritmo, lo terminas ${date === noon(now, 1) ? 'mañana' : `hacia el ${DATE.format(date)}`}.`
}
