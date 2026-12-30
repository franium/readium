import type { Book } from './book.ts'
import { dayKey } from './month.ts'

/** What the reader can set out to keep: days in a row, and pages a day. Each is optional. */
export type Habit = 'streak' | 'pages'
export type Habits = Partial<Record<Habit, number>>

export const HABITS: readonly Habit[] = ['streak', 'pages']
export const HABIT_LIMITS: Record<Habit, { min: number; max: number }> = { streak: { min: 2, max: 1000 }, pages: { min: 1, max: 1000 } }

export const isHabitGoal = (habit: Habit, value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= HABIT_LIMITS[habit].min && value <= HABIT_LIMITS[habit].max

/**
 * Pages noted today, over all the books, and the rest of the ones finished today. The reader's word is
 * enough here, even after days without a note; only the first note of a book added today is left out, since
 * it may have been half read already, unless the clock timed it.
 */
export function pagesToday(books: readonly Book[], now: number): number {
  const today = dayKey(now)
  let pages = 0
  for (const book of books) {
    const log = book.pageLog ?? []
    log.forEach(({ at, from, to }, index) => {
      if (dayKey(at) !== today) return
      const unsure = index === 0 && dayKey(book.addedAt) === today
      const timed = (book.sessions ?? []).reduce((sum, session) => (dayKey(session.at) === today ? sum + Math.max(0, session.to - session.from) : sum), 0)
      pages += Math.max(0, unsure ? Math.min(timed, to - from) : to - from)
    })
    // Finishing a book says nothing of its last page: it goes without saying.
    const finished = book.shelf === 'read' && book.finishedAt !== null && !book.finishedYearOnly && dayKey(book.finishedAt) === today
    if (finished && book.currentPage !== null && book.pageCount !== null) pages += Math.max(0, book.pageCount - book.currentPage)
  }
  return pages
}

export type HabitProgress = { title: string; state: string; value: number; met: boolean }

/** A goal in words, with how far it is today. `count` is the current streak, or the pages of today. */
export function habitProgress(habit: Habit, goal: number, count: number): HabitProgress {
  const met = count >= goal
  const value = Math.min(1, count / goal)
  if (habit === 'pages') {
    const read = count === 1 ? '1 página' : `${count} páginas`
    return { title: goal === 1 ? '1 página al día' : `${goal} páginas al día`, state: met ? `Hecho por hoy: ${read}` : `${count} de ${goal} hoy`, value, met }
  }
  const days = count === 1 ? '1 día' : `${count} días`
  return { title: `Racha de ${goal} días`, state: met ? `¡Conseguida! Llevas ${days}` : count === 0 ? 'Empieza hoy' : `Llevas ${count} de ${goal} días`, value, met }
}
