import { authorsLine, homeSummary, pageCounter, progressUnit, readingProgress, type Book } from '../library/book.ts'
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
  /** The button's words: the page, the share or the time, as the book is noted. */
  noteLabel: string
}

export function widgetBook(books: readonly Book[], now: number): Book | null {
  const { reading, next } = homeSummary(books, now)
  return reading[0] ?? next
}

const NOTE_LABEL = { pages: 'Anotar página', percent: 'Anotar %', time: 'Anotar tiempo' } as const

export function widgetData(
  books: readonly Book[],
  readDays: readonly string[],
  now: number,
  yearGoal: number | null = null,
): Omit<WidgetData, 'cover'> {
  const book = widgetBook(books, now)
  const summary = homeSummary(books, now)
  const goalYear = new Date(now).getFullYear()
  const goal = yearGoal ? `${summary.readThisYear}/${yearGoal} en ${goalYear}` : ''
  const lastDay = readDays.filter((day) => day <= dayKey(now)).sort().at(-1) ?? ''
  const { streak } = readingWeek(readDays, now)
  if (!book) {
    return { eyebrow: 'Readium', title: '¿Qué leemos ahora?', author: 'Busca tu próximo libro', pages: '', progress: -1, url: 'readium://search', noteUrl: '', streak, lastDay, goal, goalYear, noteLabel: '' }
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
    noteLabel: NOTE_LABEL[progressUnit(book)],
  }
}
