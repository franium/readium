import { authorsLine, homeSummary, pageCounter, readingProgress, type Book } from '../library/book.ts'
import { dayKey } from '../library/month.ts'

/** What the widget shows. Plain values, no nulls: they cross to another JavaScript runtime. */
export type WidgetData = {
  /** Over the title: what the book is to the reader. */
  eyebrow: string
  title: string
  author: string
  /** "120 / 300 pág. · 40 %", or empty. */
  pages: string
  /** From 0 to 1, or -1 when it is not known. */
  progress: number
  /** A picture in the widgets' folder, or empty. */
  cover: string
  /** Colours out of the cover, by commas: surface, muted text, track, button and its text. Empty for Readium's own. */
  tint: string
  /** What a tap opens. */
  url: string
  /** Opens the book ready to note the page; empty when it is not being read. */
  noteUrl: string
  /** The days marked as read from `since` on, by commas ("2026-12-16,2026-12-17"). The widget adds and removes its own. */
  days: string
  since: string
  /** How many days in a row were read right before `since`, for a streak that comes from further back. */
  before: number
  /** What was pressed on the widget and Readium has not taken yet: "2026-12-17:1" is read, "2026-12-16:0" is not. */
  marks: string
  /** "12/30 en 2026" while the year of `goalYear` lasts, or empty without a goal. */
  goal: string
  goalYear: number
}

export function widgetBook(books: readonly Book[], now: number): Book | null {
  const { reading, next } = homeSummary(books, now)
  return reading[0] ?? next
}

/** The week on show, and one more: it may be drawn days after Readium was last open. */
const DAYS_KEPT = 14

function widgetDays(readDays: readonly string[], now: number): Pick<WidgetData, 'days' | 'since' | 'before'> {
  const today = new Date(now)
  // Noon, so a change of hour never moves the day.
  const ago = (days: number) => dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days, 12).getTime())
  const since = ago(DAYS_KEPT - 1)
  const read = new Set(readDays)
  let before = 0
  while (read.has(ago(DAYS_KEPT + before))) before += 1
  return { days: readDays.filter((day) => day >= since && day <= ago(0)).join(), since, before }
}

/** The days pressed on the widget, as [day, read]. */
export function widgetMarks(marks: string | undefined): [string, boolean][] {
  return [...(marks ?? '').matchAll(/(\d{4}-\d{2}-\d{2}):([01])/g)].map(([, day = '', read]) => [day, read === '1'])
}

export function widgetData(
  books: readonly Book[],
  readDays: readonly string[],
  now: number,
  yearGoal: number | null = null,
): Omit<WidgetData, 'cover' | 'tint'> {
  const book = widgetBook(books, now)
  const summary = homeSummary(books, now)
  const goalYear = new Date(now).getFullYear()
  const goal = yearGoal ? `${summary.readThisYear}/${yearGoal} en ${goalYear}` : ''
  const week = { ...widgetDays(readDays, now), marks: '' }
  if (!book) {
    return { eyebrow: 'Readium', title: '¿Qué leemos ahora?', author: 'Busca tu próximo libro', pages: '', progress: -1, url: 'readium://search', noteUrl: '', ...week, goal, goalYear }
  }
  const reading = book.shelf === 'reading'
  const url = `readium://book/${encodeURIComponent(book.id)}`
  return {
    eyebrow: reading ? 'Leyendo ahora' : 'Tu próxima lectura',
    title: book.title,
    author: authorsLine(book.authors),
    pages: reading ? (pageCounter(book) ?? '') : '',
    progress: reading ? (readingProgress(book) ?? (book.pageCount ? 0 : -1)) : -1,
    url,
    noteUrl: reading ? `${url}?note=1` : '',
    ...week,
    goal,
    goalYear,
  }
}
