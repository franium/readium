import { formatDuration, formatRecentDate, isSameDay, progressUnit, type Book, type ReadingSession } from './book.ts'

/** The sitting being timed, kept in the settings so that it goes on with the app closed. */
export const SESSION_KEY = 'session:active'

/** `from` is the page it began on, or null when nobody had noted one. */
export type ActiveSession = {
  bookId: string
  at: number
  from: number | null
  /** Milliseconds spent in the pauses already over. */
  paused?: number
  /** When the pause going on began. */
  pausedAt?: number
}

/** Longer than this, the reader most likely forgot to stop the clock. */
export const FORGOTTEN_MINUTES = 3 * 60
/** Less reading than this says nothing about the pace. */
const MIN_PACE_MINUTES = 10

/** An audiobook goes at its own pace, whatever the clock says. */
export const canTime = (book: Book): boolean => book.shelf === 'reading' && progressUnit(book) !== 'time'

export function newSession(book: Book, now: number): ActiveSession {
  // Without a page noted, only a book begun today is sure to start at the first one.
  const from = book.currentPage ?? (book.startedAt !== null && isSameDay(book.startedAt, now) ? 0 : null)
  return { bookId: book.id, at: now, from }
}

/** The stored session, if its book is still in that same reading. */
export function activeSession(text: string | null, find: (id: string) => Book | undefined): ActiveSession | null {
  if (!text) return null
  let session: Partial<ActiveSession> | null
  try {
    session = JSON.parse(text) as Partial<ActiveSession> | null
  } catch {
    return null
  }
  if (typeof session?.bookId !== 'string' || typeof session.at !== 'number') return null
  const book = find(session.bookId)
  if (!book || !canTime(book)) return null
  const { startedAt } = book
  if (startedAt !== null && startedAt > session.at && !isSameDay(startedAt, session.at)) return null
  return {
    bookId: session.bookId,
    at: session.at,
    from: typeof session.from === 'number' ? session.from : null,
    ...(typeof session.paused === 'number' && { paused: session.paused }),
    ...(typeof session.pausedAt === 'number' && { pausedAt: session.pausedAt }),
  }
}

type Clock = Pick<ActiveSession, 'at' | 'paused' | 'pausedAt'>

/** Milliseconds read, pauses apart. */
export const readingMs = ({ at, paused = 0, pausedAt }: Clock, now: number): number => Math.max(0, (pausedAt ?? now) - at - paused)

export const minutesOf = (session: Clock, now: number): number => Math.floor(readingMs(session, now) / 60_000)

/** Pauses the clock, or sets it going again. */
export function togglePause({ pausedAt, paused = 0, ...session }: ActiveSession, now: number): ActiveSession {
  return pausedAt === undefined
    ? { ...session, ...(paused > 0 && { paused }), pausedAt: now }
    : { ...session, paused: paused + Math.max(0, now - pausedAt) }
}

/** "4:09", "23:05", "1:02:09" */
export function clockText(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

/** "Llevas 23 min leyendo." */
export function sessionLine(session: Clock, now: number): string {
  const minutes = minutesOf(session, now)
  if (session.pausedAt !== undefined) return minutes === 0 ? 'Sesión en pausa.' : `En pausa, con ${formatDuration(minutes)} leídos.`
  return minutes === 0 ? 'Sesión en marcha. Buena lectura.' : `Llevas ${formatDuration(minutes)} leyendo.`
}

const sum = (numbers: readonly number[]) => numbers.reduce((a, b) => a + b, 0)

const HOUR = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/**
 * What the notification says while Readium is out of sight. Nothing updates it there, so it tells
 * when the sitting began and not how long it has been.
 */
export function sessionNotice(session: ActiveSession, book: Pick<Book, 'title'>, now: number): { title: string; body: string } {
  const body = session.pausedAt === undefined ? `Leyendo desde las ${HOUR.format(session.at)}. Toca para volver al reloj.` : `${sessionLine(session, now)} Toca para seguir.`
  return { title: book.title, body }
}

/** Pages an hour over the sittings that say how many pages they went through; null when they are too short to tell. */
function paceOf(sessions: readonly ReadingSession[]): number | null {
  const timed = sessions.filter(({ from, to }) => to > from)
  const minutes = sum(timed.map((s) => s.minutes))
  return minutes < MIN_PACE_MINUTES ? null : (sum(timed.map((s) => s.to - s.from)) * 60) / minutes
}

/** "5 h 20 min en 8 sesiones" */
export function sessionsTotal(sessions: readonly ReadingSession[]): string {
  const count = sessions.length
  return `${formatDuration(sum(sessions.map((s) => s.minutes)))} en ${count === 1 ? '1 sesión' : `${count} sesiones`}`
}

/** "24 dic · 45 min · pág. 80 a 110"; no pages when it did not advance, or nobody knows where it began. */
export function sessionLabel({ at, minutes, from, to }: ReadingSession, now: number): string {
  return [formatRecentDate(at, now), formatDuration(minutes), to > from ? `pág. ${from} a ${to}` : null].filter(Boolean).join(' · ')
}

/** The time timed over the whole library, in minutes, and the pace of those sittings. */
export function timedReading(books: readonly Book[], now: number): { month: number; total: number; pagesPerHour: number | null } {
  const sessions = books.flatMap((book) => book.sessions ?? [])
  const today = new Date(now)
  const start = new Date(today.getFullYear(), today.getMonth(), 1).getTime()
  return {
    month: sum(sessions.filter(({ at }) => at >= start).map((s) => s.minutes)),
    total: sum(sessions.map((s) => s.minutes)),
    pagesPerHour: paceOf(sessions),
  }
}

/** Pages an hour in the timed sittings of this reading, and the minutes left at that pace; null without enough to go by. */
export function sessionPace(book: Book): { pagesPerHour: number; minutesLeft: number | null } | null {
  const pagesPerHour = paceOf(
    (book.sessions ?? []).filter(({ at }) => book.startedAt === null || at >= book.startedAt || isSameDay(at, book.startedAt)),
  )
  if (pagesPerHour === null) return null
  const left = book.pageCount && book.currentPage !== null ? book.pageCount - book.currentPage : 0
  return { pagesPerHour, minutesLeft: left > 0 ? Math.ceil((left * 60) / pagesPerHour) : null }
}

/** "Lees 42 páginas por hora: te quedan unas 3 h 20 min." */
export function paceLine(book: Book): string | null {
  const pace = sessionPace(book)
  if (!pace) return null
  const pages = Math.max(1, Math.round(pace.pagesPerHour))
  const lead = `Lees ${pages === 1 ? '1 página' : `${pages} páginas`} por hora`
  if (pace.minutesLeft === null) return `${lead}.`
  // To the nearest ten minutes: more would be pretending.
  const left = pace.minutesLeft < 10 ? pace.minutesLeft : Math.round(pace.minutesLeft / 10) * 10
  return `${lead}: te ${left === 1 ? 'queda' : 'quedan'} ${left < 60 ? 'unos' : 'unas'}\u00a0${formatDuration(left).replaceAll(' ', '\u00a0')}.`
}
