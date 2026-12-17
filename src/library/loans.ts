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
