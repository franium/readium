import { authorsLine, homeSummary, pageCounter, readingProgress, type Book } from '../library/book.ts'
import { dayKey, readingWeek } from '../library/month.ts'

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
  /** The streak as it stood on `lastDay` ("2026-12-17"): whoever draws it knows whether it still holds. */
  streak: number
  lastDay: string
  /** "12/30 en 2026" while the year of `goalYear` lasts, or empty without a goal. */
  goal: string
  goalYear: number
  /** Marks today as read; whoever draws the widget knows by `lastDay` whether it already is. Empty before the app is first opened. */
  readUrl: string
}

export function widgetBook(books: readonly Book[], now: number): Book | null {
  const { reading, next } = homeSummary(books, now)
  return reading[0] ?? next
}

const READ_URL = 'readium://read-today'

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
  const lastDay = readDays.filter((day) => day <= dayKey(now)).sort().at(-1) ?? ''
  const { streak } = readingWeek(readDays, now)
  if (!book) {
    return { eyebrow: 'Readium', title: '¿Qué leemos ahora?', author: 'Busca tu próximo libro', pages: '', progress: -1, url: 'readium://search', noteUrl: '', streak, lastDay, goal, goalYear, readUrl: READ_URL }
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
    streak,
    lastDay,
    goal,
    goalYear,
    readUrl: READ_URL,
  }
}
