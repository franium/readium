import { finishDates, type Book } from './book.ts'

const DAY_MS = 86_400_000

const startOfDay = (date: number) => new Date(date).setHours(0, 0, 0, 0)

/** How many days a reading took, at least one. */
export function readingDays(startedAt: number, finishedAt: number): number {
  // Rounded: the day the clocks change is an hour shorter or longer.
  return Math.max(1, Math.round((startOfDay(finishedAt) - startOfDay(startedAt)) / DAY_MS))
}

/** What is worth saying of a book just finished: how many the year has now, and how long it took. */
export function finishLine(book: Book, books: readonly Book[]): string {
  const finishedAt = book.finishedAt ?? Date.now()
  const year = new Date(finishedAt).getFullYear()
  const count = books.flatMap(finishDates).filter((date) => new Date(date).getFullYear() === year).length
  const first = count <= 1
  const tally = first ? `Es el primer libro que terminas en ${year}.` : `Ya llevas ${count} libros leídos en ${year}.`
  if (book.startedAt === null) return tally
  const days = readingDays(book.startedAt, finishedAt)
  return `${tally} ${first ? 'Lo leíste' : 'Este lo terminaste'} en ${days === 1 ? 'un día' : `${days} días`}.`
}
