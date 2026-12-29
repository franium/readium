import type { BookCards } from './cards.ts'
import type { Series } from './series.ts'
import type { Topic } from './topics.ts'

/** Reading shelves: "Leyendo", "Por leer", "Leídos" and "Dejados". */
export type Shelf = 'reading' | 'want' | 'read' | 'dropped'

export const SHELVES: readonly Shelf[] = ['reading', 'want', 'read', 'dropped']

/** The shelves a book can be saved on. Leaving a book unfinished is offered only while reading it. */
export const MAIN_SHELVES: readonly Shelf[] = ['reading', 'want', 'read']

export const SHELF_LABEL: Record<Shelf, string> = {
  reading: 'Leyendo',
  want: 'Por leer',
  read: 'Leídos',
  dropped: 'Dejados',
}

/** Catalog data for a book, as search returns it. */
export type BookInfo = {
  id: string
  title: string
  authors: string[]
  coverUrl: string | null
  publishedYear: number | null
  pageCount: number | null
  description: string | null
  /** ISBN-13, when the source gives one. */
  isbn?: string | null
}

/** A book saved in the user's library. Timestamps are epoch milliseconds. */
export type Book = BookInfo & {
  shelf: Shelf
  rating: number | null
  addedAt: number
  updatedAt: number
  startedAt: number | null
  finishedAt: number | null
  /** Set when only the year of `finishedAt` is known; its month and day mean nothing. */
  finishedYearOnly?: true
  /** Page reached in the current reading (Leyendo). */
  currentPage: number | null
  /** Private notes or review. */
  notes: string | null
  /** Earlier finished readings, kept when the book leaves Leídos (re-reads), oldest first. */
  pastReads: PastRead[]
  /** ISBN-13 when known (barcode scan, search result or import), used to spot duplicates. */
  isbn: string | null
  /** Pages read on each day a page was noted, oldest first; absent until the first one. */
  pageLog?: PageNote[]
  /** Sittings timed with the clock, oldest first; absent until the first one. */
  sessions?: ReadingSession[]
  /** When the reader chose it as the next one to read, while it waits on Por leer. */
  nextUp?: number
  /** The copy the reader has: on paper, as an ebook or as an audiobook. */
  format?: BookFormat
  /** Who has the reader's copy, and since when. */
  lentTo?: Loan
  /** The reader wants it but has no copy yet: the wish list of Por leer. */
  wanted?: true
  /** Above its five stars, for the reader: see `isMasterpiece`. */
  masterpiece?: true
  /** Length of the audiobook in minutes, when the copy is one. */
  duration?: number
  /** Minutes of the audiobook listened to in the current reading. */
  listened?: number
  /** Passages the reader copied, in the order they were added; absent until the first one. */
  quotes?: Quote[]
  /** People, places and ideas with their notes; absent until the first one. */
  cards?: BookCards
  /** When the reader left it unfinished (Dejados). */
  droppedAt?: number
  /** Absent until known; null when the reader says it has none. */
  series?: Series | null
  /** Absent until known; empty when the reader wants none. */
  topics?: Topic[]
  /** The version of the lookup that last asked a catalogue for the series and topics. */
  catalogVersion?: number
}

/** A sitting timed by the reader: when it began, how long it took and the pages it went through. */
export type ReadingSession = { at: number; minutes: number; from: number; to: number }

export type PastRead = { startedAt: number | null; finishedAt: number; finishedYearOnly?: true }

/** One day's reading: the page it began on and the one it reached. */
export type PageNote = { at: number; from: number; to: number }

export const FORMATS = ['paper', 'ebook', 'audio'] as const
export type BookFormat = (typeof FORMATS)[number]
export const FORMAT_LABEL: Record<BookFormat, string> = { paper: 'Papel', ebook: 'Ebook', audio: 'Audiolibro' }

export type Loan = { name: string; at: number }
export const LOAN_NAME_MAX = 60

/** A passage of the book; `page` is null when the reader did not say. */
export type Quote = { id: string; text: string; page: number | null }

export function newBook(info: BookInfo, shelf: Shelf, now: number): Book {
  return {
    ...info,
    shelf,
    rating: null,
    addedAt: now,
    updatedAt: now,
    startedAt: shelf === 'reading' ? now : null,
    finishedAt: shelf === 'read' ? now : null,
    currentPage: null,
    notes: null,
    pastReads: [],
    isbn: info.isbn ?? null,
  }
}

type LaterFields = 'currentPage' | 'notes' | 'pastReads' | 'isbn'

/** Books saved before progress, notes, past reads and ISBN existed lack those fields. */
export function withBookDefaults(book: Omit<Book, LaterFields> & Partial<Pick<Book, LaterFields>>): Book {
  return {
    ...book,
    currentPage: book.currentPage ?? null,
    notes: book.notes ?? null,
    pastReads: book.pastReads ?? [],
    isbn: book.isbn ?? null,
  }
}

export function moveToShelf(book: Book, shelf: Shelf, now: number): Book {
  if (book.shelf === shelf) return book
  // Being the next one only means something while it waits.
  // Reading or having read it means the reader got hold of a copy: it leaves the wish list.
  const { finishedYearOnly, droppedAt: _droppedAt, nextUp: _nextUp, wanted, listened, ...rest } = book
  // Picking up a book left unfinished goes on where it was; any other start is a new reading.
  const resumes = shelf === 'reading' && book.shelf === 'dropped'
  // Leaving Leídos (a re-read, or back to Por leer) keeps the finished reading in the history.
  const archived =
    book.shelf === 'read' && book.finishedAt !== null
      ? [
          ...book.pastReads,
          { startedAt: book.startedAt, finishedAt: book.finishedAt, ...(finishedYearOnly && { finishedYearOnly }) },
        ]
      : book.pastReads
  return {
    ...rest,
    pastReads: archived,
    shelf,
    updatedAt: now,
    // Back from Leídos to Por leer, the start belongs to the reading that ended, not to the next one.
    startedAt: shelf === 'reading' && !(resumes && book.startedAt !== null) ? now : book.shelf === 'read' ? null : book.startedAt,
    finishedAt: shelf === 'read' ? now : null,
    currentPage: shelf === 'reading' && !resumes ? null : book.currentPage,
    ...(listened !== undefined && !(shelf === 'reading' && !resumes) && { listened }),
    ...(wanted && shelf !== 'reading' && shelf !== 'read' && { wanted }),
    ...(shelf === 'dropped' && { droppedAt: now }),
  }
}

/** In quarters of a star, from one of them to five stars. */
export function isValidRating(rating: number): boolean {
  return Number.isInteger(rating * 4) && rating > 0 && rating <= 5
}

export function rateBook(book: Book, rating: number | null, now: number): Book {
  if (rating !== null && !isValidRating(rating)) {
    throw new RangeError(`Invalid rating ${rating}: expected quarters of a star up to 5`)
  }
  const { masterpiece, ...rest } = book
  return { ...rest, rating, updatedAt: now, ...(masterpiece && rating === 5 && { masterpiece }) }
}

/** Sets a book with five stars above the others that have them, or takes it back. The rating stays. */
export function setMasterpiece(book: Book, masterpiece: boolean, now: number): Book {
  const { masterpiece: _masterpiece, ...rest } = book
  if (!masterpiece) return { ...rest, updatedAt: now }
  if (book.rating !== 5) throw new RangeError('Only a book with five stars can be a masterpiece')
  return { ...rest, masterpiece: true, updatedAt: now }
}

function assertNotFuture(date: number, now: number) {
  if (date > now) throw new RangeError('Reading dates cannot be in the future')
}

/** Changes when the reading started; it cannot be after the finish date. */
export function setStartedAt(book: Book, day: number, now: number): Book {
  // The day comes at noon: a page noted that morning still belongs to this reading.
  const firstNote = book.pageLog?.find(({ at }) => at >= (book.startedAt ?? 0) && isSameDay(at, day))
  const startedAt = Math.min(day, firstNote?.at ?? day)
  assertNotFuture(startedAt, now)
  const finishedAt =
    book.finishedYearOnly && book.finishedAt !== null
      ? yearOnlyDate(new Date(book.finishedAt).getFullYear(), startedAt)
      : book.finishedAt
  if (finishedAt !== null && startedAt > finishedAt) {
    throw new RangeError('Start date cannot be after the finish date')
  }
  return { ...book, startedAt, finishedAt, updatedAt: now }
}

/** Changes when a read book was finished; it cannot be before the start date. */
export function setFinishedAt(book: Book, finishedAt: number, now: number): Book {
  if (book.shelf !== 'read') throw new RangeError('Only read books have a finish date')
  assertNotFuture(finishedAt, now)
  if (book.startedAt !== null && finishedAt < book.startedAt) {
    throw new RangeError('Finish date cannot be before the start date')
  }
  const { finishedYearOnly: _yearOnly, ...rest } = book
  return { ...rest, finishedAt, updatedAt: now }
}

/**
 * The stored date when only the year is known: its first day, so exact dates of that year sort as
 * more recent, or the start date when the reading began later that year.
 */
function yearOnlyDate(year: number, startedAt: number | null): number {
  const firstDay = new Date(year, 0, 1, 12).getTime()
  return startedAt !== null && new Date(startedAt).getFullYear() === year ? Math.max(firstDay, startedAt) : firstDay
}

/** Records that a read book was finished some time in `year`, when the reader does not know the day. */
export function setFinishedYear(book: Book, year: number, now: number): Book {
  if (book.shelf !== 'read') throw new RangeError('Only read books have a finish date')
  if (year > new Date(now).getFullYear()) throw new RangeError('Reading dates cannot be in the future')
  const finishedAt = yearOnlyDate(year, book.startedAt)
  if (book.startedAt !== null && finishedAt < book.startedAt) {
    throw new RangeError('Finish date cannot be before the start date')
  }
  return { ...book, finishedAt, finishedYearOnly: true, updatedAt: now }
}

/**
 * Puts in Leídos a book read before Readium knew: some time in `year`, or nobody remembers when
 * (null). One already there keeps the date it has.
 */
export function markAsRead(book: Book, year: number | null, now: number): Book {
  if (book.shelf === 'read' && (book.finishedAt !== null || year === null)) return book
  const undated: Book = book.shelf === 'read' ? book : { ...moveToShelf(book, 'read', now), finishedAt: null }
  return year !== null && canFinishInYear(undated, year) ? setFinishedYear(undated, year, now) : undated
}

/**
 * Puts a book in Leídos, finished some time in `year` or nobody remembers when (null), whatever date it
 * had: the reader is saying it now. A start date after that year is wrong then, so it goes.
 */
export function finishedIn(book: Book, year: number | null, now: number): Book {
  const { finishedYearOnly: _yearOnly, ...read } = moveToShelf(book, 'read', now)
  const undated: Book = { ...read, finishedAt: null, updatedAt: now }
  if (year === null) return undated
  const startsLater = undated.startedAt !== null && new Date(undated.startedAt).getFullYear() > year
  return setFinishedYear(startsLater ? { ...undated, startedAt: null } : undated, year, now)
}

/** The latest start date a book accepts: its finish day, or the end of the year when only that is known. */
export function lastStartDate(book: Pick<Book, 'finishedAt' | 'finishedYearOnly'>, now: number): number {
  if (book.finishedAt === null) return now
  if (!book.finishedYearOnly) return book.finishedAt
  return Math.min(now, new Date(new Date(book.finishedAt).getFullYear(), 11, 31, 12).getTime())
}

/** Whether `year` can be recorded as the finish year: a read book with no finish date, not started later. */
export function canFinishInYear(book: Pick<Book, 'shelf' | 'startedAt' | 'finishedAt'>, year: number): boolean {
  return (
    book.shelf === 'read' &&
    book.finishedAt === null &&
    (book.startedAt === null || new Date(book.startedAt).getFullYear() <= year)
  )
}

const DATE_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatReadingDate(date: number): string {
  return DATE_FORMAT.format(date).replace('.', '')
}

const TIME_FORMAT = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** "17 dic 2026, 20:05" */
export const formatDateTime = (time: number) => `${formatReadingDate(time)}, ${TIME_FORMAT.format(time)}`

const DAY_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })

/** "12 dic", with the year only when it is not the current one. */
export function formatRecentDate(date: number, now: number): string {
  if (new Date(date).getFullYear() !== new Date(now).getFullYear()) return formatReadingDate(date)
  return DAY_FORMAT.format(date).replace('.', '')
}

/** A finish date as the reader knows it: the exact day, just the year, or null without one. */
export function formatFinishDate(read: { finishedAt: number | null; finishedYearOnly?: true }): string | null {
  if (read.finishedAt === null) return null
  return read.finishedYearOnly ? String(new Date(read.finishedAt).getFullYear()) : formatReadingDate(read.finishedAt)
}

export function booksOnShelf(books: readonly Book[], shelf: Shelf): Book[] {
  return books.filter((b) => b.shelf === shelf).sort((a, b) => b.updatedAt - a.updatedAt)
}

export function shelfCounts(books: readonly Book[]): Record<Shelf, number> {
  const counts: Record<Shelf, number> = { reading: 0, want: 0, read: 0, dropped: 0 }
  for (const book of books) counts[book.shelf] += 1
  return counts
}

/** Average of the books that have a rating, one decimal. */
export function averageRatingOf(books: readonly Book[]): number | null {
  const ratings = books.map((b) => b.rating).filter((r): r is number => r !== null)
  return ratings.length === 0 ? null : Math.round((ratings.reduce((sum, r) => sum + r, 0) / ratings.length) * 10) / 10
}

/** All-time figures for Perfil. A book counts once; its pages count every time it was read. */
export function readerStats(books: readonly Book[]): { finished: number; pages: number; fiveStars: number } {
  const stats = { finished: 0, pages: 0, fiveStars: 0 }
  for (const book of books) {
    const readings = book.pastReads.length + (book.shelf === 'read' ? 1 : 0)
    if (readings === 0) continue
    stats.finished += 1
    stats.pages += readings * (book.pageCount ?? 0)
    if (book.rating === 5) stats.fiveStars += 1
  }
  return stats
}

const MONTH_FORMAT = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })

/** The month the library began ("marzo de 2019"). Imported books keep their original date, or 0 without one. */
export function librarySince(books: readonly Book[]): string | null {
  const dates = books.map((b) => b.addedAt).filter((date) => date > 0)
  return dates.length === 0 ? null : MONTH_FORMAT.format(dates.reduce((a, b) => Math.min(a, b)))
}

export type HomeSummary = {
  isEmpty: boolean
  /** Books being read, most recently started first. */
  reading: Book[]
  /** The book the reader chose to read next, else the oldest one waiting on "Por leer", a saga from its first volume on. */
  next: Book | null
  /** Books waiting on "Por leer", oldest first, without `next` while Inicio features it. */
  waiting: Book[]
  readThisYear: number
  /** Average rating of the rated books read this year, one decimal. */
  averageRating: number | null
  wantCount: number
  lastRead: Book[]
  /** Books in Leídos with no finish date (imports): no year can count them. */
  undatedRead: number
}

const HOME_ROW_LIMIT = 10

const sameSeries = (a: NonNullable<Book['series']>, b: NonNullable<Book['series']>) =>
  a.key && b.key ? a.key === b.key : normalizeKey(a.name) === normalizeKey(b.name)

/**
 * What to read instead of a waiting book: an earlier volume of its series also waiting, the book
 * itself, or nothing while an earlier volume is still being read.
 */
export function firstToRead(book: Book, books: readonly Book[]): Book | null {
  const { series } = book
  const position = series?.position ?? null
  if (!series || position === null) return book
  const earlier = books.filter((b) => b !== book && b.series && b.series.position !== null && b.series.position < position && sameSeries(b.series, series))
  if (earlier.some((b) => b.shelf === 'reading')) return null
  const waiting = earlier.filter((b) => b.shelf === 'want').sort((a, b) => (a.series?.position ?? 0) - (b.series?.position ?? 0))
  return waiting[0] ?? book
}

/** The waiting books in the order to read them: the oldest first, but a saga from its first volume on. */
function inReadingOrder(waiting: readonly Book[], books: readonly Book[]): Book[] {
  const first = [...new Set(waiting.map((book) => firstToRead(book, books)).filter((b): b is Book => b !== null))]
  return [...first, ...waiting.filter((b) => !first.includes(b))]
}

export function homeSummary(books: readonly Book[], now: number): HomeSummary {
  const year = new Date(now).getFullYear()
  const reading = books.filter((b) => b.shelf === 'reading').sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
  const waitingSince = inReadingOrder(books.filter((b) => b.shelf === 'want').sort((a, b) => a.addedAt - b.addedAt), books)
  // The latest choice wins: another one may be left over from a backup.
  const chosen = waitingSince.filter((b) => b.nextUp !== undefined).sort((a, b) => (b.nextUp ?? 0) - (a.nextUp ?? 0))[0]
  const want = chosen ? [chosen, ...waitingSince.filter((b) => b !== chosen)] : waitingSince
  const read = books.filter((b) => b.shelf === 'read').sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
  const inYear = (date: number) => new Date(date).getFullYear() === year
  // Every reading finished this year counts, re-reads included; a book's rating counts once.
  const finishedThisYear = books.map((b) => finishDates(b).filter(inYear).length)
  const readThisYear = finishedThisYear.reduce((sum, n) => sum + n, 0)
  const thisYear = books.filter((_, i) => (finishedThisYear[i] ?? 0) > 0)

  return {
    isEmpty: books.length === 0,
    reading,
    next: want[0] ?? null,
    waiting: want.slice(reading.length === 0 ? 1 : 0).slice(0, HOME_ROW_LIMIT),
    readThisYear,
    averageRating: averageRatingOf(thisYear),
    wantCount: want.length,
    lastRead: read.slice(0, HOME_ROW_LIMIT),
    undatedRead: read.filter((b) => b.finishedAt === null).length,
  }
}

/** What opens Inicio: a greeting for the hour, and a line on where the reader is. */
export function homeGreeting({ reading, next }: Pick<HomeSummary, 'reading' | 'next'>, now: number): { hello: string; line: string } {
  const hour = new Date(now).getHours()
  const hello = hour >= 6 && hour < 14 ? 'Buenos días.' : hour >= 14 && hour < 21 ? 'Buenas tardes.' : 'Buenas noches.'
  const current = reading[0]
  if (!current) return { hello, line: next ? '¿Empezamos un libro?' : '¿Qué leemos ahora?' }
  if (current.currentPage === null || !current.pageCount) return { hello, line: 'Tu lectura te espera.' }
  const left = current.pageCount - current.currentPage
  const of = reading.length > 1 ? `de ${current.title}` : 'de tu lectura actual'
  if (left <= 0) return { hello, line: `Has llegado a la última página ${of}.` }
  return { hello, line: `${left === 1 ? 'Te queda 1 página' : `Te quedan ${left} páginas`} ${of}.` }
}

/** Letters that carry their stroke inside, so taking the accents away leaves them: many catalogues write "Stanisław" as "Stanislaw". */
const STROKED: Record<string, string> = { ł: 'l', ø: 'o', đ: 'd', ð: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i' }

/** Lowercase, and every letter as it is typed without accents. */
export const plainLetters = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[łøđðßæœı]/g, (letter) => STROKED[letter] ?? letter)

/** Text for comparing: no case, accents or punctuation. */
export const normalizeKey = (text: string) =>
  plainLetters(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Title + first author, ignoring case, accents and punctuation: the same work from another source. */
export function bookKey(book: Pick<BookInfo, 'title' | 'authors'>): string {
  return `${normalizeKey(book.title)}|${normalizeKey(book.authors[0] ?? '')}`
}

/**
 * The saved book that is the same as `info` under another id (another provider or edition):
 * same ISBN first, otherwise same title and first author.
 */
export function findDuplicate(books: readonly Book[], info: Pick<BookInfo, 'id' | 'title' | 'authors' | 'isbn'>): Book | undefined {
  const others = books.filter((b) => b.id !== info.id)
  if (info.isbn) {
    const sameIsbn = others.find((b) => b.isbn === info.isbn)
    if (sameIsbn) return sameIsbn
  }
  const key = bookKey(info)
  return others.find((b) => bookKey(b) === key)
}

/** `findDuplicate` for a whole list of results, the saved copy itself included: the book of the library each one is, by id. */
export function savedCopies(books: readonly Book[], results: readonly Pick<BookInfo, 'id' | 'title' | 'authors' | 'isbn'>[]): Map<string, Book> {
  const byId = new Map(books.map((b) => [b.id, b]))
  const byIsbn = new Map<string, Book>()
  const byKey = new Map<string, Book>()
  for (const book of books) {
    if (book.isbn && !byIsbn.has(book.isbn)) byIsbn.set(book.isbn, book)
    const key = bookKey(book)
    if (!byKey.has(key)) byKey.set(key, book)
  }
  const copies = new Map<string, Book>()
  for (const result of results) {
    const copy = byId.get(result.id) ?? (result.isbn ? byIsbn.get(result.isbn) : undefined) ?? byKey.get(bookKey(result))
    if (copy) copies.set(result.id, copy)
  }
  return copies
}

/** Every date the book was finished: past readings plus the current one when it is in Leídos. */
export function finishDates(book: Pick<Book, 'shelf' | 'finishedAt' | 'pastReads'>): number[] {
  const past = book.pastReads.map((r) => r.finishedAt)
  return book.shelf === 'read' && book.finishedAt !== null ? [...past, book.finishedAt] : past
}

export function authorsLine(authors: readonly string[]): string {
  return authors.length === 0 ? 'Autor desconocido' : authors.join(', ')
}

/** A sharper cover for large displays: Google Books thumbnails are 128px wide, Open Library -M is 180px. */
export function largeCoverUrl(url: string | null): string | null {
  if (!url) return null
  if (url.startsWith('https://books.google.com/books/content')) return `${url}&fife=w600`
  return url.replace(/^(https:\/\/covers\.openlibrary\.org\/b\/.+)-M\.jpg/, '$1-L.jpg')
}

/** Book descriptions arrive as light HTML and sometimes start with stray punctuation. */
export function plainDescription(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    // Some catalogues send markdown: drop headings and emphasis markers that wrap a word.
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/(?<![\w*])([*_])(?=\S)([^*_\n]*?\S)\1(?![\w*])/g, '$2')
    .trim()
    .replace(/^[.,;:·\-–—\s]+/, '')
}

/** Records the page reached in a book being read. */
export function setCurrentPage(book: Book, page: number, now: number): Book {
  if (book.shelf !== 'reading') throw new RangeError('Only books being read have a current page')
  if (!Number.isInteger(page) || page < 0) throw new RangeError(`Invalid page ${page}`)
  // Google Books sends 0 for some volumes: treat it as unknown, like null.
  if (book.pageCount && page > book.pageCount) {
    throw new RangeError(`Page ${page} is beyond the last page (${book.pageCount})`)
  }
  const log = book.pageLog ?? []
  const last = log.at(-1)
  // Noting the page again on the same day, in the same reading, corrects that day's entry.
  const continues = last !== undefined && last.at >= (book.startedAt ?? 0) && isSameDay(last.at, now)
  const pageLog = continues
    ? [...log.slice(0, -1), { ...last, at: now, to: page }]
    : [...log, { at: now, from: book.currentPage ?? 0, to: page }]
  return { ...book, currentPage: page, pageLog, updatedAt: now }
}

/** Longest sitting accepted: a day. */
export const SESSION_MAX_MINUTES = 24 * 60

/** Records a timed sitting and the page it reached. `from` is null when nobody knows where it began: its pages do not count. */
export function recordSession(book: Book, { at, from }: { at: number; from: number | null }, page: number, minutes: number, now: number): Book {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > SESSION_MAX_MINUTES) throw new RangeError(`Invalid minutes ${minutes}`)
  const noted = page === book.currentPage ? book : setCurrentPage(book, page, now)
  return { ...noted, sessions: [...(book.sessions ?? []), { at, minutes, from: from ?? page, to: page }], updatedAt: now }
}

/** Corrects how long a timed sitting took; `at`, when it began, tells it from the others. */
export function setSessionMinutes(book: Book, at: number, minutes: number, now: number): Book {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > SESSION_MAX_MINUTES) throw new RangeError(`Invalid minutes ${minutes}`)
  return { ...book, sessions: (book.sessions ?? []).map((s) => (s.at === at ? { ...s, minutes } : s)), updatedAt: now }
}

/** Forgets a timed sitting, not the page it reached. An empty list says they were removed here. */
export function removeSession(book: Book, at: number, now: number): Book {
  return { ...book, sessions: (book.sessions ?? []).filter((s) => s.at !== at), updatedAt: now }
}

export const isSameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()

/** The page at a share of the book. The page it is on stays when it already is that share: saving again must not move it. */
export function pageAtPercent(book: Pick<Book, 'currentPage'>, percent: number, pageCount: number): number {
  const { currentPage } = book
  if (currentPage !== null && Math.round((currentPage / pageCount) * 100) === percent) return currentPage
  return Math.round((percent / 100) * pageCount)
}

/** Share of the book read, from 0 to 1, or null without a page or page count. */
export function readingProgress(book: ProgressFields): number | null {
  // An audiobook's own clock is exact; its page is only a proportion of it.
  if (book.format === 'audio' && book.duration && book.listened !== undefined) return Math.min(1, book.listened / book.duration)
  if (book.currentPage === null || !book.pageCount) return null
  return Math.min(1, book.currentPage / book.pageCount)
}

/** "190 / 760 pág. · 25 %"; null when neither the page nor the total is known. */
export function pageCounter(book: ProgressFields): string | null {
  const unit = progressUnit({ format: book.format, pageCount: book.pageCount })
  if (unit !== 'pages') {
    const line = progressLine(book)
    const progress = readingProgress(book)
    return unit === 'time' && line && progress !== null ? `${line} · ${Math.round(progress * 100)} %` : line
  }
  const page = book.currentPage ?? 0
  if (!book.pageCount) return page > 0 ? `Pág. ${page}` : null
  return `${page} / ${book.pageCount} pág. · ${Math.round(Math.min(1, page / book.pageCount) * 100)} %`
}

/** Chooses a waiting book as the next one to read, or (null) takes the choice back. */
export function setNextUp(book: Book, chosen: boolean, now: number): Book {
  if (book.shelf !== 'want') throw new RangeError('Only a book waiting on Por leer can be the next one')
  const { nextUp: _nextUp, ...rest } = book
  return { ...rest, ...(chosen && { nextUp: now }), updatedAt: now }
}

export function setFormat(book: Book, format: BookFormat | null, now: number): Book {
  // Having it in some format is having it; the time listened only means something for an audiobook.
  const { format: _format, wanted: _wanted, duration, listened, ...rest } = book
  const audio = format === 'audio'
  return {
    ...rest,
    ...(format && { format }),
    ...(audio && duration !== undefined && { duration }),
    ...(audio && listened !== undefined && { listened }),
    updatedAt: now,
  }
}

/** Puts the book on the wish list (no copy yet, so no format and nobody holding it), or takes it off. */
export function setWanted(book: Book, wanted: boolean, now: number): Book {
  if (!wanted) {
    const { wanted: _wanted, ...rest } = book
    return { ...rest, updatedAt: now }
  }
  const { format: _format, lentTo: _lentTo, duration: _duration, listened: _listened, ...rest } = book
  return { ...rest, wanted: true, updatedAt: now }
}

/** Longest audiobook accepted: a week. */
export const DURATION_MAX = 7 * 24 * 60

/**
 * Time listened to an audiobook out of its length, both in minutes. With the page count known it also
 * moves the page in proportion, so streaks, pace and statistics count it like any other reading.
 */
export function setListened(book: Book, listened: number, duration: number, now: number): Book {
  if (book.shelf !== 'reading') throw new RangeError('Only books being read have a current position')
  if (!Number.isInteger(duration) || duration < 1 || duration > DURATION_MAX) throw new RangeError(`Invalid duration ${duration}`)
  if (!Number.isInteger(listened) || listened < 0 || listened > duration) throw new RangeError(`Invalid time ${listened}`)
  const timed = { ...book, duration, listened, updatedAt: now }
  if (!book.pageCount) return timed
  const page = Math.round((listened / duration) * book.pageCount)
  return page === book.currentPage ? timed : { ...setCurrentPage(timed, page, now), duration, listened }
}

/** "3 h 20 min", "45 min", "9 h". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** How the reader notes their progress in this book: by page, by share (ebooks) or by time (audiobooks). */
export type ProgressUnit = 'pages' | 'percent' | 'time'
export function progressUnit(book: Pick<Book, 'format' | 'pageCount'>): ProgressUnit {
  if (book.format === 'audio') return 'time'
  // A share needs a total to turn into pages; without one the page is all there is.
  return book.format === 'ebook' && book.pageCount ? 'percent' : 'pages'
}

type ProgressFields = Pick<Book, 'currentPage' | 'pageCount'> & Partial<Pick<Book, 'format' | 'duration' | 'listened'>>

/**
 * The progress in the book's own unit: "Página 202 de 240" ("202 / 240 pág." compact), "45 %"
 * or "3 h 20 min de 9 h"; null when there is nothing to say yet.
 */
export function progressLine(book: ProgressFields, compact = false): string | null {
  const page = book.currentPage ?? 0
  const unit = progressUnit({ format: book.format, pageCount: book.pageCount })
  if (unit === 'time') {
    if (book.listened === undefined) return book.duration ? `Dura ${formatDuration(book.duration)}` : null
    return book.duration ? `${formatDuration(book.listened)} de ${formatDuration(book.duration)}` : formatDuration(book.listened)
  }
  if (unit === 'percent') return `${Math.round((readingProgress(book) ?? 0) * 100)} % leído`
  if (!book.pageCount) return page > 0 ? `Página ${page}` : null
  return compact ? `${page} / ${book.pageCount} pág.` : `Página ${page} de ${book.pageCount}`
}

/** Lends the reader's copy to someone, or (null) has it back. */
export function setLoan(book: Book, name: string | null, now: number): Book {
  const { lentTo: _lentTo, ...rest } = book
  const trimmed = name?.trim() ?? ''
  if (name !== null && (trimmed === '' || trimmed.length > LOAN_NAME_MAX)) throw new RangeError('Invalid name')
  return { ...rest, ...(name !== null && { lentTo: { name: trimmed, at: now } }), updatedAt: now }
}

export const NOTES_MAX_LENGTH = 5000

export function setNotes(book: Book, notes: string, now: number): Book {
  const trimmed = notes.trim()
  if (trimmed.length > NOTES_MAX_LENGTH) throw new RangeError(`Notes cannot exceed ${NOTES_MAX_LENGTH} characters`)
  return { ...book, notes: trimmed === '' ? null : trimmed, updatedAt: now }
}

export const QUOTE_MAX_LENGTH = 2000

/** Adds a quote, at the end or at a place of the list, or replaces the one with the same id. */
export function saveQuote(book: Book, quote: Quote, now: number, place = Infinity): Book {
  const text = quote.text.trim()
  if (text === '' || text.length > QUOTE_MAX_LENGTH) throw new RangeError(`A quote has 1 to ${QUOTE_MAX_LENGTH} characters`)
  if (quote.page !== null && (!Number.isInteger(quote.page) || quote.page < 1)) throw new RangeError(`Invalid page ${quote.page}`)
  const saved = { id: quote.id, text, page: quote.page }
  const quotes = book.quotes ?? []
  const known = quotes.some(({ id }) => id === quote.id)
  return { ...book, quotes: known ? quotes.map((q) => (q.id === quote.id ? saved : q)) : [...quotes.slice(0, place), saved, ...quotes.slice(place)], updatedAt: now }
}

/** Leaves an empty list behind, which says they were removed here. */
export function removeQuote(book: Book, id: string, now: number): Book {
  return removeQuotes(book, [id], now)
}

export function removeQuotes(book: Book, ids: readonly string[], now: number): Book {
  return { ...book, quotes: (book.quotes ?? []).filter((quote) => !ids.includes(quote.id)), updatedAt: now }
}

/** Those of the passages the book does not have yet, as quotes to add. The same one with other punctuation is no new one. */
export function newQuotes(book: Book, passages: readonly string[], now: number): Quote[] {
  const quotes = book.quotes ?? []
  const known = new Set(quotes.map(({ text }) => normalizeKey(text)))
  // The id tells when it was added: each one gets a moment of its own, after those of before.
  const from = Math.max(now, ...quotes.map(({ id }) => (Number(id.slice(1)) || 0) + 1))
  return passages
    .filter((text) => {
      const key = normalizeKey(text)
      if (key === '' || known.has(key)) return false
      known.add(key)
      return true
    })
    .map((text, index) => ({ id: `q${from + index}`, text, page: null }))
}

export type BookSort = 'date' | 'title' | 'author' | 'rating'

export const BOOK_SORT_LABEL: Record<BookSort, string> = {
  date: 'Fecha',
  title: 'Título',
  author: 'Autor',
  rating: 'Puntuación',
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** What a search finds in a book besides its title and authors: a line of the reader's own. */
export type BookMatch = { where: 'notes' | 'quote' | 'card' | 'series' | 'loan'; text: string }

const SNIPPET = 60

/** The words around the match, so that it shows on one line. */
function around(text: string, needle: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= SNIPPET) return flat
  const at = fold(flat).indexOf(needle)
  // From the start of a word.
  const start = at <= 20 ? 0 : flat.indexOf(' ', at - 20) + 1
  const piece = flat.slice(start, start + SNIPPET).trim()
  return `${start > 0 ? '…' : ''}${piece}${start + SNIPPET < flat.length ? '…' : ''}`
}

/** Where the query is in the reader's notes, quotes, cards, series or loan, or null. */
export function bookMatch(book: Book, query: string): BookMatch | null {
  const needle = fold(query.trim())
  if (needle === '') return null
  const has = (text: string | null | undefined) => text !== null && text !== undefined && fold(text).includes(needle)
  if (book.series && has(book.series.name)) return { where: 'series', text: book.series.name }
  if (book.lentTo && has(book.lentTo.name)) return { where: 'loan', text: book.lentTo.name }
  if (has(book.notes)) return { where: 'notes', text: around(book.notes ?? '', needle) }
  const quote = book.quotes?.find((q) => has(q.text))
  if (quote) return { where: 'quote', text: around(quote.text, needle) }
  const found = book.cards?.cards.find((card) => has(card.name))?.name ?? book.cards?.notes.find((note) => has(note.text))?.text
  return found === undefined ? null : { where: 'card', text: around(found, needle) }
}

/** Books whose title, authors, notes, quotes, cards, series or loan contain the query, ignoring case and accents. */
export function filterBooks(books: readonly Book[], query: string): Book[] {
  const needle = fold(query.trim())
  if (needle === '') return [...books]
  return books.filter((b) => fold(b.title).includes(needle) || b.authors.some((a) => fold(a).includes(needle)) || bookMatch(b, query) !== null)
}

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

/** The date that matters on each shelf: when it was finished, started or saved. */
function shelfDate(book: Book, shelf: Shelf): number {
  if (shelf === 'read') return book.finishedAt ?? 0
  if (shelf === 'reading') return book.startedAt ?? 0
  if (shelf === 'dropped') return book.droppedAt ?? book.updatedAt
  return book.addedAt
}

/** Volumes in reading order; those without a number go last, by title. */
export function compareVolumes(a: Book, b: Book): number {
  const [first, second] = [a.series?.position ?? Infinity, b.series?.position ?? Infinity]
  // Infinity - Infinity is NaN.
  return first === second ? collator.compare(a.title, b.title) : first - second
}

/**
 * The books of a shelf in the order chosen. A series stays together and in reading order, where the
 * first of its books falls; by rating, only those with the same stars, so the best still go first.
 */
export function sortBooks(books: readonly Book[], sort: BookSort, shelf: Shelf): Book[] {
  const byDate = (a: Book, b: Book) => shelfDate(b, shelf) - shelfDate(a, shelf) || b.updatedAt - a.updatedAt
  const compare: Record<BookSort, (a: Book, b: Book) => number> = {
    date: byDate,
    title: (a, b) => collator.compare(a.title, b.title),
    author: (a, b) => collator.compare(a.authors[0] ?? '', b.authors[0] ?? '') || collator.compare(a.title, b.title),
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byDate(a, b),
  }
  const blocks = new Map<string, Book[]>()
  for (const book of [...books].sort(compare[sort])) {
    const key = book.series ? `series:${normalizeKey(book.series.name)}:${sort === 'rating' ? book.rating : ''}` : `book:${book.id}`
    const block = blocks.get(key)
    if (block) block.push(book)
    else blocks.set(key, [book])
  }
  return [...blocks.values()].flatMap((block) => block.sort(compareVolumes))
}

export const GOAL_MAX = 999

export function isValidGoal(goal: number): boolean {
  return Number.isInteger(goal) && goal >= 1 && goal <= GOAL_MAX
}

export type GoalStatus = {
  /** Share of the goal reached, from 0 to 1. */
  ratio: number
  remaining: number
  pace: 'done' | 'ahead' | 'on-track' | 'behind'
  /** Books ahead of or behind the pace. */
  by: number
}

/** Progress towards a yearly goal, compared with the books the elapsed part of the year asks for. */
export function goalStatus(goal: number, read: number, now: number): GoalStatus {
  const year = new Date(now).getFullYear()
  const start = new Date(year, 0, 1).getTime()
  const end = new Date(year + 1, 0, 1).getTime()
  const expected = Math.floor((goal * (now - start)) / (end - start))
  const diff = read - expected
  return {
    ratio: Math.min(1, read / goal),
    remaining: Math.max(0, goal - read),
    pace: read >= goal ? 'done' : diff > 0 ? 'ahead' : diff < 0 ? 'behind' : 'on-track',
    by: read >= goal ? 0 : Math.abs(diff),
  }
}

/** Catalogue fields an import leaves empty that a search result can fill. */
export function needsDetails(book: Pick<Book, 'description' | 'coverUrl'>): boolean {
  return book.description === null || book.coverUrl === null
}

/**
 * Fills the empty catalogue fields (cover, synopsis, pages, year) from a search result. Never
 * touches the reader's data or `updatedAt`: this is not an edit, so restores and re-imports
 * keep their usual "newest wins" behaviour.
 */
export function withMissingDetails(book: Book, info: BookInfo): Book {
  const next: Book = {
    ...book,
    coverUrl: book.coverUrl ?? info.coverUrl,
    description: book.description ?? info.description,
    pageCount: book.pageCount ?? info.pageCount,
    publishedYear: book.publishedYear ?? info.publishedYear,
    isbn: book.isbn ?? info.isbn ?? null,
  }
  const changed =
    next.isbn !== book.isbn ||
    next.coverUrl !== book.coverUrl ||
    next.description !== book.description ||
    next.pageCount !== book.pageCount ||
    next.publishedYear !== book.publishedYear
  return changed ? next : book
}
