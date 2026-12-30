import { FORMATS, isValidGoal, isValidRating, SHELVES, type Book, type BookFormat, type Loan, type PageNote, type PastRead, type Quote, type ReadingSession, type Shelf } from '../library/book.ts'
import { parseCards } from '../library/cards.ts'
import { createCollections, isCollection, type Collection } from '../library/collections.ts'
import { HABITS, isHabitGoal, type Habits } from '../library/habits.ts'
import { keepCover, keptCovers } from '../library/sharper-cover.ts'
import { isSeries } from '../library/series.ts'
import type { Profile, SettingsStore } from '../library/settings-store.ts'
import { isTopic } from '../library/topics.ts'
import { keepSeriesName, keptSeriesNames } from './translate-series.ts'

const FORMAT = 'readium-backup'
/**
 * v2 adds yearly goals, past readings and ISBN; v1 files still restore. Collections, the profile,
 * series, topics, daily pages, timed sittings, quotes, cards, daily goals, format, loans, the next book, the wish list and audiobook time came later as optional fields, so the app versions that do not know them still
 * read the books. Those versions do reject a file with books left unfinished.
 */
const VERSION = 2
const SUPPORTED = [1, 2]

export class BackupError extends Error {
  override name = 'BackupError'
}

/** Yearly reading goals by year ("2026" -> 24). */
export type Goals = Record<string, number>

/** What makes the library the reader's own, left out when there is none. */
/** The choices that stop Readium from changing something on its own: series named and covers chosen by hand. */
export type Kept = { seriesNames?: string[]; covers?: string[] }

export type Personal = { collections?: Collection[]; profile?: Profile; readDays?: string[]; habits?: Habits; kept?: Kept }

export type Backup = {
  books: Book[]
  goals: Goals
  /** Its app knew of formats and loans: a book without them has none. Older copies just do not say. */
  complete?: true
} & Personal

export function serializeBackup(books: readonly Book[], now: number, goals: Goals = {}, personal: Personal = {}): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now, complete: true, books, goals, ...personal })
}

export function personalData(settings: SettingsStore): Personal {
  const collections = createCollections(settings).all()
  const profile = settings.profile()
  const readDays = settings.readDays()
  const habits = settings.habits()
  const seriesNames = keptSeriesNames(settings)
  const covers = keptCovers(settings)
  return {
    ...(collections.length > 0 && { collections: [...collections] }),
    ...(Object.keys(profile).length > 0 && { profile }),
    ...(readDays.length > 0 && { readDays }),
    ...(Object.keys(habits).length > 0 && { habits }),
    ...((seriesNames.length > 0 || covers.length > 0) && {
      kept: { ...(seriesNames.length > 0 && { seriesNames }), ...(covers.length > 0 && { covers }) },
    }),
  }
}

/** Brings back the choices of a backup. They only ever add a protection, so nothing here is overwritten. */
export function restoreKept(settings: SettingsStore, { seriesNames = [], covers = [] }: Kept): void {
  for (const key of seriesNames) keepSeriesName(settings, key)
  for (const id of covers) keepCover(settings, id)
}

const DAY_MS = 24 * 60 * 60 * 1000
export const BACKUP_REMINDER_MIN_BOOKS = 10
export const BACKUP_REMINDER_DAYS = 60

/**
 * Whether Inicio should suggest exporting a copy: the library is worth protecting and there has
 * been no export (or a snoozed reminder) for a while.
 */
export function backupReminderDue(
  bookCount: number,
  lastExportAt: number | null,
  snoozedAt: number | null,
  now: number,
): boolean {
  if (bookCount < BACKUP_REMINDER_MIN_BOOKS) return false
  const last = Math.max(lastExportAt ?? 0, snoozedAt ?? 0)
  return now - last > BACKUP_REMINDER_DAYS * DAY_MS
}

export function backupFileName(now: number): string {
  const d = new Date(now)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `readium-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`
}

type Json = Record<string, unknown>

const isString = (v: unknown): v is string => typeof v === 'string'
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const orNull = <T>(guard: (v: unknown) => v is T) => (v: unknown): v is T | null => v === null || guard(v)

function toBook(raw: unknown, index: number): Book {
  const fail = (field: string): never => {
    throw new BackupError(`Book ${index + 1} has an invalid ${field}`)
  }
  if (typeof raw !== 'object' || raw === null) fail('record')
  const b = raw as Json
  if (!isString(b.id) || b.id === '') fail('id')
  if (!isString(b.title)) fail('title')
  if (!Array.isArray(b.authors) || !b.authors.every(isString)) fail('authors')
  if (!orNull(isString)(b.coverUrl)) fail('coverUrl')
  if (!orNull(isNumber)(b.publishedYear)) fail('publishedYear')
  if (!orNull(isNumber)(b.pageCount)) fail('pageCount')
  if (!orNull(isString)(b.description)) fail('description')
  if (!(SHELVES as readonly unknown[]).includes(b.shelf)) fail('shelf')
  if (!(b.rating === null || (isNumber(b.rating) && isValidRating(b.rating)))) fail('rating')
  if (!isNumber(b.addedAt)) fail('addedAt')
  if (!isNumber(b.updatedAt)) fail('updatedAt')
  if (!orNull(isNumber)(b.startedAt)) fail('startedAt')
  if (!orNull(isNumber)(b.finishedAt)) fail('finishedAt')
  if (!isYearOnly(b.finishedYearOnly)) fail('finishedYearOnly')
  // Added after version 1 shipped: older backups do not have them.
  const currentPage = b.currentPage ?? null
  const notes = b.notes ?? null
  if (!(currentPage === null || (Number.isInteger(currentPage) && (currentPage as number) >= 0))) fail('currentPage')
  if (!orNull(isString)(notes)) fail('notes')
  const pastReads = b.pastReads ?? []
  const isbn = b.isbn ?? null
  if (!Array.isArray(pastReads) || !pastReads.every(isPastRead)) fail('pastReads')
  if (!(isbn === null || (isString(isbn) && /^\d{13}$/.test(isbn)))) fail('isbn')

  if (!(b.droppedAt === undefined || isNumber(b.droppedAt))) fail('droppedAt')
  if (!(b.catalogVersion === undefined || isNumber(b.catalogVersion))) fail('catalogVersion')
  if (!(b.series === undefined || b.series === null || isSeries(b.series))) fail('series')
  if (!(b.topics === undefined || Array.isArray(b.topics))) fail('topics')
  if (!(b.pageLog === undefined || (Array.isArray(b.pageLog) && b.pageLog.every(isPageNote)))) fail('pageLog')
  if (!(b.sessions === undefined || (Array.isArray(b.sessions) && b.sessions.every(isSession)))) fail('sessions')
  if (!(b.nextUp === undefined || isNumber(b.nextUp))) fail('nextUp')
  if (!(b.format === undefined || (FORMATS as readonly unknown[]).includes(b.format))) fail('format')
  if (!(b.lentTo === undefined || isLoan(b.lentTo))) fail('lentTo')
  if (!(b.wanted === undefined || b.wanted === true)) fail('wanted')
  if (!(b.masterpiece === undefined || b.masterpiece === true)) fail('masterpiece')
  if (!(b.duration === undefined || isNumber(b.duration))) fail('duration')
  if (!(b.listened === undefined || isNumber(b.listened))) fail('listened')
  if (!(b.quotes === undefined || (Array.isArray(b.quotes) && b.quotes.every(isQuote)))) fail('quotes')
  const cards = b.cards === undefined ? undefined : (parseCards(b.cards) ?? fail('cards'))
  const series = b.series as Book['series']

  // Rebuild the record so unknown fields never reach storage.
  return {
    id: b.id as string,
    title: b.title as string,
    authors: b.authors as string[],
    coverUrl: b.coverUrl as string | null,
    publishedYear: b.publishedYear as number | null,
    pageCount: b.pageCount as number | null,
    description: b.description as string | null,
    shelf: b.shelf as Shelf,
    rating: b.rating as number | null,
    addedAt: b.addedAt as number,
    updatedAt: b.updatedAt as number,
    startedAt: b.startedAt as number | null,
    finishedAt: b.finishedAt as number | null,
    ...(b.finishedYearOnly === true && { finishedYearOnly: true }),
    currentPage: currentPage as number | null,
    notes: notes as string | null,
    pastReads: (pastReads as PastRead[]).map((r) => ({
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
      ...(r.finishedYearOnly && { finishedYearOnly: true }),
    })),
    isbn: isbn as string | null,
    ...(b.pageLog !== undefined && {
      pageLog: (b.pageLog as PageNote[]).map(({ at, from, to }) => ({ at, from, to })),
    }),
    ...(b.sessions !== undefined && {
      sessions: (b.sessions as ReadingSession[]).map(({ at, minutes, from, to }) => ({ at, minutes, from, to })),
    }),
    ...(b.nextUp !== undefined && { nextUp: b.nextUp as number }),
    ...(b.format !== undefined && { format: b.format as BookFormat }),
    ...(b.wanted === true && { wanted: true as const }),
    ...(b.masterpiece === true && { masterpiece: true as const }),
    ...(b.duration !== undefined && { duration: b.duration as number }),
    ...(b.listened !== undefined && { listened: b.listened as number }),
    ...(b.lentTo !== undefined && { lentTo: { name: (b.lentTo as Loan).name, at: (b.lentTo as Loan).at } }),
    ...(b.quotes !== undefined && {
      quotes: (b.quotes as Quote[]).map(({ id, text, page }) => ({ id, text, page })),
    }),
    ...(cards !== undefined && { cards }),
    ...(b.droppedAt !== undefined && { droppedAt: b.droppedAt as number }),
    ...(series !== undefined && {
      series: series && { name: series.name, position: series.position, ...(series.key && { key: series.key }) },
    }),
    // A topic from a newer version of the app is not worth losing the copy for.
    ...(b.topics !== undefined && { topics: (b.topics as unknown[]).filter(isTopic) }),
    ...(b.catalogVersion !== undefined && { catalogVersion: b.catalogVersion as number }),
  }
}

/** Optional mark, only ever written as `true`. */
const isYearOnly = (v: unknown): v is true | undefined => v === undefined || v === true

function isPastRead(v: unknown): v is PastRead {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Json
  return isNumber(r.finishedAt) && orNull(isNumber)(r.startedAt) && isYearOnly(r.finishedYearOnly)
}

function isPageNote(v: unknown): v is PageNote {
  if (typeof v !== 'object' || v === null) return false
  const { at, from, to } = v as Json
  return isNumber(at) && isNumber(from) && isNumber(to)
}

function isSession(v: unknown): v is ReadingSession {
  return isPageNote(v) && isNumber((v as Json).minutes)
}

function isLoan(v: unknown): v is Loan {
  if (typeof v !== 'object' || v === null) return false
  const { name, at } = v as Json
  return isString(name) && name.trim() !== '' && isNumber(at)
}

function isQuote(v: unknown): v is Quote {
  if (typeof v !== 'object' || v === null) return false
  const { id, text, page } = v as Json
  return isString(id) && id !== '' && isString(text) && orNull(isNumber)(page)
}

function toGoals(raw: unknown): Goals {
  if (raw === undefined) return {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new BackupError('The goals are invalid')
  const goals: Goals = {}
  for (const [year, goal] of Object.entries(raw)) {
    if (!/^\d{4}$/.test(year) || !isNumber(goal) || !isValidGoal(goal)) throw new BackupError(`Invalid goal for ${year}`)
    goals[year] = goal
  }
  return goals
}

function toCollections(raw: unknown): Collection[] {
  if (!Array.isArray(raw)) throw new BackupError('The collections are invalid')
  return raw.map((c: unknown, index) => {
    if (!isCollection(c)) throw new BackupError(`Collection ${index + 1} is invalid`)
    return { id: c.id, name: c.name, bookIds: c.bookIds, createdAt: c.createdAt, updatedAt: c.updatedAt }
  })
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

function toProfile(raw: unknown): Profile {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new BackupError('The profile is invalid')
  const { name, photo } = raw as Json
  if (name !== undefined && !isString(name)) throw new BackupError('The profile name is invalid')
  if (photo !== undefined && !(isString(photo) && BASE64.test(photo))) throw new BackupError('The profile photo is invalid')
  return { ...(name !== undefined && { name }), ...(photo !== undefined && { photo }) }
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => isString(s) && s !== '')

function toKept(raw: unknown): Kept {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new BackupError('The kept choices are invalid')
  const { seriesNames, covers } = raw as Json
  if (!(seriesNames === undefined || isStrings(seriesNames)) || !(covers === undefined || isStrings(covers))) {
    throw new BackupError('The kept choices are invalid')
  }
  return { ...(seriesNames !== undefined && { seriesNames }), ...(covers !== undefined && { covers }) }
}

function toReadDays(raw: unknown): string[] {
  if (!Array.isArray(raw) || !raw.every((day) => isString(day) && /^\d{4}-\d{2}-\d{2}$/.test(day))) {
    throw new BackupError('The days read are invalid')
  }
  return raw as string[]
}

function toHabits(raw: unknown): Habits {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new BackupError('The daily goals are invalid')
  const habits: Habits = {}
  for (const habit of HABITS) {
    const goal = (raw as Json)[habit]
    if (goal === undefined) continue
    if (!isHabitGoal(habit, goal)) throw new BackupError(`Invalid daily goal: ${habit}`)
    habits[habit] = goal
  }
  return habits
}

/** Parses a backup file. Anything invalid rejects the whole file, so nothing partial is restored. */
export function parseBackup(text: string): Backup {
  let doc: unknown
  try {
    doc = JSON.parse(text)
  } catch {
    throw new BackupError('The file is not valid JSON')
  }
  if (typeof doc !== 'object' || doc === null || (doc as Json).format !== FORMAT) {
    throw new BackupError('The file is not a Readium backup')
  }
  const { version, complete, books, goals, collections, profile, readDays, habits, kept } = doc as Json
  if (!SUPPORTED.includes(version as number)) throw new BackupError(`Unsupported backup version ${String(version)}`)
  if (!Array.isArray(books)) throw new BackupError('The backup has no book list')
  return {
    books: books.map(toBook),
    goals: toGoals(goals),
    ...(complete === true && { complete }),
    ...(collections !== undefined && { collections: toCollections(collections) }),
    ...(profile !== undefined && { profile: toProfile(profile) }),
    ...(readDays !== undefined && { readDays: toReadDays(readDays) }),
    ...(habits !== undefined && { habits: toHabits(habits) }),
    ...(kept !== undefined && { kept: toKept(kept) }),
  }
}
