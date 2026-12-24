import { type Book, type PageNote, type PastRead } from './book.ts'
import { bookCount } from './group.ts'

export type MonthSummary = {
  /** "diciembre" */
  month: string
  /** Readings finished this month; those dated only by year cannot count. */
  finished: number
  /** Pages read this month, as far as they are known: of those readings, and of the books still open. */
  pages: number
  started: number
  previousMonth: string
  /** Readings finished the month before. */
  previous: number
}

const MONTH_NAME = new Intl.DateTimeFormat('es-ES', { month: 'long' })

export type Reading = Pick<PastRead, 'startedAt' | 'finishedYearOnly'> & { finishedAt: number | null }

/** Every time the book was read, the current one included. */
export function readings(book: Book): Reading[] {
  const { startedAt, finishedAt, finishedYearOnly } = book
  return [...book.pastReads, { startedAt, finishedAt: book.shelf === 'read' ? finishedAt : null, ...(finishedYearOnly && { finishedYearOnly }) }]
}

const pagesOf = (notes: readonly PageNote[]) => notes.reduce((sum, { from, to }) => sum + Math.max(0, to - from), 0)

/** Notes of the current reading; earlier readings leave theirs in the log. */
function currentNotes(book: Book): PageNote[] {
  // Without a start date, whatever came after the last reading that ended.
  const since = book.startedAt ?? (book.pastReads.at(-1)?.finishedAt ?? -1) + 1
  return (book.pageLog ?? []).filter(({ at }) => at >= since)
}

/** Pages of a finished reading that belong to the months before. Only the current reading is told apart. */
function notedBefore(book: Book, finishedAt: number, start: number): number {
  if (book.shelf !== 'read' || book.finishedAt !== finishedAt) return 0
  return pagesOf(currentNotes(book).filter(({ at }) => at < start))
}

/** Pages read this month of a book not finished: all of them if it was started in it, else the noted ones. */
function openPages(book: Book, start: number, end: number): number {
  if (book.currentPage === null || (book.shelf !== 'reading' && book.shelf !== 'dropped')) return 0
  if (book.startedAt !== null && book.startedAt >= start) return book.currentPage
  return pagesOf(currentNotes(book).filter(({ at }) => at >= start && at < end))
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
  const finished = finishes.filter(({ date }) => date >= start && date < end)
  return {
    month: MONTH_NAME.format(start),
    finished: finished.length,
    pages:
      finished.reduce((sum, { book, date }) => sum + Math.max(0, (book.pageCount ?? 0) - notedBefore(book, date, start)), 0) +
      books.reduce((sum, book) => sum + openPages(book, start, end), 0),
    started: books.flatMap(readings).filter((r) => r.startedAt !== null && r.startedAt >= start && r.startedAt < end).length,
    previousMonth: MONTH_NAME.format(previousStart),
    previous: finishes.filter(({ date }) => date >= previousStart && date < start).length,
  }
}

/** The month in a sentence, up to its page count; whoever shows it adds "894 páginas leídas." when there are pages. */
export function monthLead({ finished, started, pages }: Pick<MonthSummary, 'finished' | 'started' | 'pages'>): string {
  if (finished === 0 && started === 0) return pages > 0 ? 'Este mes sumas' : 'Todavía no has terminado ningún libro este mes.'
  const both = finished > 0 && started > 0
  const done = both
    ? `Has terminado ${bookCount(finished)} y empezado ${started} este mes`
    : finished > 0
      ? `Has terminado ${bookCount(finished)} este mes`
      : `Has empezado ${bookCount(started)} este mes`
  return pages > 0 ? `${done}${both ? ',' : ''} y sumas` : `${done}.`
}

export type ReadingWeek = {
  /** Monday to Sunday of the week of `now`. */
  days: { date: number; read: boolean; when: 'past' | 'today' | 'future' }[]
  /** Days in a row with reading up to today, or up to yesterday while today has none yet. */
  streak: number
}

/** A day by its local date, as the settings store keeps it ("2026-12-17"). */
export function dayKey(time: number): string {
  const date = new Date(time)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The week and streak of the days the reader marked as read. */
export function readingWeek(readDays: readonly string[], now: number): ReadingWeek {
  const read = new Set(readDays)
  const today = new Date(now)
  // Noon, so a change of hour never moves the day.
  const dayAt = (offset: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 12).getTime()
  const isRead = (offset: number) => read.has(dayKey(dayAt(offset)))
  const sinceMonday = (today.getDay() + 6) % 7
  const days = Array.from({ length: 7 }, (_, index) => {
    const offset = index - sinceMonday
    const when = offset === 0 ? ('today' as const) : offset < 0 ? ('past' as const) : ('future' as const)
    return { date: dayAt(offset), read: isRead(offset), when }
  })
  const last = isRead(0) ? 0 : 1
  let streak = 0
  while (isRead(-last - streak)) streak += 1
  return { days, streak }
}

export type ReadingDay = { date: number; day: number; read: boolean; when: 'past' | 'today' | 'future' }

export type ReadingMonth = {
  /** "diciembre de 2026" */
  title: string
  /** Weeks from Monday to Sunday; the days outside the month are null. */
  weeks: (ReadingDay | null)[][]
  /** Days marked as read in the month. */
  read: number
}

const MONTH_TITLE = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })

/** The month `offset` months away from that of `now` (0 is this one, -1 the one before), a row a week. */
export function readingMonth(readDays: readonly string[], now: number, offset = 0): ReadingMonth {
  const read = new Set(readDays)
  const today = new Date(now)
  const todayKey = dayKey(now)
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1, 12)
  const year = first.getFullYear()
  const month = first.getMonth()
  const length = new Date(year, month + 1, 0).getDate()
  const cells: (ReadingDay | null)[] = Array.from({ length: (first.getDay() + 6) % 7 }, () => null)
  for (let day = 1; day <= length; day += 1) {
    // Noon, so a change of hour never moves the day.
    const date = new Date(year, month, day, 12).getTime()
    const key = dayKey(date)
    const when = key === todayKey ? ('today' as const) : key < todayKey ? ('past' as const) : ('future' as const)
    cells.push({ date, day, read: read.has(key), when })
  }
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7))
  return { title: MONTH_TITLE.format(first), weeks, read: cells.filter((cell) => cell?.read).length }
}

const CHEERS: Record<number, string> = {
  3: 'Tres días seguidos. Así empieza un hábito.',
  7: 'Una semana entera leyendo.',
  14: 'Dos semanas sin soltar el libro.',
  30: 'Un mes leyendo cada día.',
  50: 'Cincuenta días entre páginas.',
  365: 'Un año entero leyendo cada día.',
}

/** A word on the days of a streak worth one; the rest pass in silence. */
export function streakCheer(streak: number): string | null {
  if (CHEERS[streak]) return CHEERS[streak]
  return streak > 0 && streak % 100 === 0 ? `${streak} días seguidos. Ya es parte de ti.` : null
}
