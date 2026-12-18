import type { Book } from './book.ts'

const DAY_MS = 86_400_000

/** "hoy", "hace 3 días", "hace 2 meses", "hace más de un año". */
export function lentFor(at: number, now: number): string {
  const days = Math.floor((now - at) / DAY_MS)
  if (days < 1) return 'hoy'
  if (days === 1) return 'ayer'
  if (days < 30) return `hace ${days} días`
  const months = Math.floor(days / 30)
  if (months < 12) return months === 1 ? 'hace un mes' : `hace ${months} meses`
  return months < 24 ? 'hace más de un año' : `hace ${Math.floor(months / 12)} años`
}

/** The books lent, the longest away first. */
export const lentBooks = (books: readonly Book[]): Book[] =>
  books.filter((b) => b.lentTo).sort((a, b) => (a.lentTo?.at ?? 0) - (b.lentTo?.at ?? 0))

/** Lent for this long, the reader may well have forgotten it. */
export const LONG_LOAN_DAYS = 60

export const isLongLoan = (at: number, now: number): boolean => now - at >= LONG_LOAN_DAYS * DAY_MS

/**
 * When to remind the reader of each loan: the morning it turns long, at 11:00. Only those still
 * ahead; the ones already long show on Prestados.
 */
export function loanReminders(books: readonly Book[], now: number): { id: string; date: number; title: string; name: string }[] {
  return lentBooks(books).flatMap((book) => {
    const loan = book.lentTo
    if (!loan) return []
    const day = new Date(loan.at + LONG_LOAN_DAYS * DAY_MS)
    const date = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 11).getTime()
    return date > now ? [{ id: book.id, date, title: book.title, name: loan.name }] : []
  })
}
