import { normalizeKey, type Book } from './book.ts'
import { readings } from './month.ts'
import { seriesGroups, seriesId } from './series.ts'
import type { SettingsStore } from './settings-store.ts'
import { commonTopics, isTopic, TOPIC_LABEL, type Topic } from './topics.ts'

/**
 * What the reader sets out to read in a year, besides how many books. Only what they chose is kept: how far
 * they are always comes from the library, so correcting a date or taking a book back needs nothing else.
 */
type Goal =
  /** To finish a series, as far as the library has it. */
  | { kind: 'series'; series: string }
  /** Books that waited for more than a year. */
  | { kind: 'dusty'; target: number }
  /** Authors never read before. */
  | { kind: 'authors'; target: number }
  | { kind: 'topic'; topic: Topic; target: number }
  | { kind: 'long'; target: number }

export type Challenge = Goal & { id: string; year: number; createdAt: number; updatedAt: number }
export type ChallengeKind = Challenge['kind']
/** One not taken yet. */
export type ChallengeDraft = Goal

export const CHALLENGE_KINDS: readonly ChallengeKind[] = ['series', 'dusty', 'authors', 'topic', 'long']
/** More at once would turn reading into a list of duties. */
export const CHALLENGES_MAX = 3
export const TARGET_MAX = 50
export const LONG_PAGES = 600
const WAIT_MS = 365 * 86_400_000

export type ChallengeProgress = {
  done: number
  target: number
  finished: boolean
  /** The books that count, the latest first. */
  counted: Book[]
}

/** The years with room for one more: this one and, in December, the one to come. */
export function yearsWithRoom(challenges: readonly Challenge[], now: number): number[] {
  const today = new Date(now)
  const year = today.getFullYear()
  return (today.getMonth() === 11 ? [year, year + 1] : [year]).filter((y) => challenges.filter((c) => c.year === y).length < CHALLENGES_MAX)
}

const yearStart = (year: number) => new Date(year, 0, 1).getTime()

/** From the day it was taken, or the first of its year when that comes later. */
function span({ year, createdAt }: Challenge): { from: number; to: number } {
  return { from: Math.max(yearStart(year), new Date(createdAt).setHours(0, 0, 0, 0)), to: yearStart(year + 1) }
}

type Finish = { book: Book; at: number; startedAt: number | null; first: boolean }

/** Every reading that ended between two dates, by date. One known only by its year cannot tell whether it did. */
function finishesIn(books: readonly Book[], from: number, to: number): Finish[] {
  return books
    .flatMap((book) =>
      readings(book).flatMap((reading, index): Finish[] =>
        reading.finishedAt !== null && !reading.finishedYearOnly && reading.finishedAt >= from && reading.finishedAt < to
          ? [{ book, at: reading.finishedAt, startedAt: reading.startedAt, first: index === 0 }]
          : [],
      ),
    )
    .sort((a, b) => a.at - b.at)
}

const isRead = (book: Book, before = Infinity) =>
  readings(book).some(({ finishedAt }, index) => (finishedAt === null ? book.shelf === 'read' && index === book.pastReads.length : finishedAt < before))

const authorKey = (book: Book) => normalizeKey(book.authors[0] ?? '')

/** Added so long ago when it was begun. A book imported without the date does not say. */
const waitedLong = (book: Book, until: number) => book.addedAt > 0 && until - book.addedAt >= WAIT_MS

const seriesBooks = (books: readonly Book[], name: string) => seriesGroups(books).find(({ id }) => id === seriesId(name))?.books ?? []

/** The same book read twice counts once. */
const distinct = (finishes: readonly Finish[]) => [...new Map(finishes.map((finish) => [finish.book.id, finish])).values()]

/** The readings that count, one for each thing counted. */
function counting(challenge: Exclude<Challenge, { kind: 'series' }>, books: readonly Book[]): Finish[] {
  const { from, to } = span(challenge)
  const finishes = finishesIn(books, from, to)
  if (challenge.kind === 'dusty') return distinct(finishes.filter(({ book, at, startedAt, first }) => first && waitedLong(book, startedAt ?? at)))
  if (challenge.kind === 'topic') return distinct(finishes.filter(({ book }) => book.topics?.includes(challenge.topic)))
  if (challenge.kind === 'long') return distinct(finishes.filter(({ book }) => (book.pageCount ?? 0) >= LONG_PAGES))
  const known = new Set(books.filter((book) => isRead(book, from)).map(authorKey))
  const met = new Map<string, Finish>()
  for (const finish of finishes) {
    const key = authorKey(finish.book)
    if (key !== '' && !known.has(key) && !met.has(key)) met.set(key, finish)
  }
  return [...met.values()]
}

export function challengeProgress(challenge: Challenge, books: readonly Book[]): ChallengeProgress {
  if (challenge.kind === 'series') {
    const all = seriesBooks(books, challenge.series)
    const counted = all.filter((book) => isRead(book, span(challenge).to))
    return { done: counted.length, target: all.length, finished: all.length > 0 && counted.length === all.length, counted: counted.reverse() }
  }
  const counted = counting(challenge, books)
  return { done: counted.length, target: challenge.target, finished: counted.length >= challenge.target, counted: counted.map(({ book }) => book).reverse() }
}

/** Books on Por leer (or in hand) that would take it further, those being read first. */
export function challengeCandidates(challenge: ChallengeDraft, books: readonly Book[], now: number): Book[] {
  const open = books.filter((book) => book.shelf === 'reading' || book.shelf === 'want')
  const known = challenge.kind === 'authors' ? new Set(books.filter((book) => isRead(book)).map(authorKey)) : null
  const fitting =
    challenge.kind === 'series'
      ? seriesBooks(books, challenge.series).filter((book) => open.includes(book) && !isRead(book))
      : open.filter((book) => {
          if (challenge.kind === 'dusty') return book.pastReads.length === 0 && waitedLong(book, book.startedAt ?? now)
          if (challenge.kind === 'topic') return book.topics?.includes(challenge.topic)
          if (challenge.kind === 'long') return (book.pageCount ?? 0) >= LONG_PAGES
          return authorKey(book) !== '' && !known?.has(authorKey(book))
        })
  // A series goes in its order; of the rest, the one that has waited the longest.
  const order = challenge.kind === 'series' ? fitting : fitting.sort((a, b) => a.addedAt - b.addedAt)
  return [...order.filter((book) => book.shelf === 'reading'), ...order.filter((book) => book.shelf !== 'reading')]
}

/** Series begun and not finished, the closest to the end first. */
export function openSeries(books: readonly Book[]): { name: string; left: number }[] {
  return seriesGroups(books)
    .map((group) => ({ name: group.name, read: group.books.filter((book) => isRead(book)).length, total: group.books.length }))
    .filter(({ read, total }) => read > 0 && read < total)
    .map(({ name, read, total }) => ({ name, left: total - read }))
    .sort((a, b) => a.left - b.left)
}

/** The topics waiting on Por leer, the least read first: the ones that take the reader somewhere else. */
export function rareTopics(books: readonly Book[]): Topic[] {
  const waiting = books.filter((book) => book.shelf === 'want')
  const read = books.filter((book) => isRead(book))
  const times = (topic: Topic) => read.filter((book) => book.topics?.includes(topic)).length
  return commonTopics(waiting, Infinity)
    .map((topic) => ({ topic, times: times(topic) }))
    .sort((a, b) => a.times - b.times)
    .map(({ topic }) => topic)
}

const clamp = (count: number, min: number, max: number) => Math.min(max, Math.max(min, count))

/** One of each kind that this library can take on, with a target within reach. */
export function challengeIdeas(books: readonly Book[], now: number): ChallengeDraft[] {
  const ideas: ChallengeDraft[] = []
  const series = openSeries(books)[0]
  if (series) ideas.push({ kind: 'series', series: series.name })
  const dusty = challengeCandidates({ kind: 'dusty', target: 1 }, books, now).length
  if (dusty > 0) ideas.push({ kind: 'dusty', target: clamp(dusty, 1, 5) })
  ideas.push({ kind: 'authors', target: 3 })
  const topic = rareTopics(books)[0]
  if (topic) ideas.push({ kind: 'topic', topic, target: clamp(books.filter((book) => book.shelf === 'want' && book.topics?.includes(topic)).length, 1, 3) })
  ideas.push({ kind: 'long', target: 1 })
  return ideas
}

const books = (count: number) => (count === 1 ? 'un libro' : `${count} libros`)

export function challengeTitle(challenge: ChallengeDraft): string {
  switch (challenge.kind) {
    case 'series':
      return `Terminar ${challenge.series}`
    case 'dusty':
      return challenge.target === 1 ? 'Rescatar un libro olvidado' : `Rescatar ${challenge.target} libros olvidados`
    case 'authors':
      return challenge.target === 1 ? 'Conocer a un autor nuevo' : `Conocer a ${challenge.target} autores nuevos`
    case 'topic':
      return `Leer ${books(challenge.target)} de ${TOPIC_LABEL[challenge.topic]}`
    case 'long':
      return `Leer ${books(challenge.target)} de ${LONG_PAGES} páginas o más`
  }
}

/** What counts, in a line. */
export const CHALLENGE_RULE: Record<ChallengeKind, string> = {
  series: 'Cuentan los tomos que tienes en tu biblioteca.',
  dusty: 'Cuentan los que llevaban más de un año en tu biblioteca al empezarlos.',
  authors: 'Cuentan los autores de los que no habías terminado ningún libro.',
  topic: 'Cuentan los libros con ese tema en su página.',
  long: 'Cuentan los libros con sus páginas apuntadas.',
}

const UNIT: Record<ChallengeKind, [string, string]> = {
  series: ['tomo', 'tomos'],
  dusty: ['libro', 'libros'],
  authors: ['autor', 'autores'],
  topic: ['libro', 'libros'],
  long: ['libro', 'libros'],
}

/** "2 de 5 libros" */
export function progressText({ kind }: Pick<Challenge, 'kind'>, { done, target }: Pick<ChallengeProgress, 'done' | 'target'>): string {
  return `${done} de ${target} ${UNIT[kind][target === 1 ? 0 : 1]}`
}

/** Of what finishing a book has moved, the line for the celebration; null when it moved none. */
export function challengeNews(challenges: readonly Challenge[], before: readonly Book[], after: readonly Book[]): string | null {
  const moved = challenges.flatMap((challenge) => {
    const now = challengeProgress(challenge, after)
    return now.done > challengeProgress(challenge, before).done ? [{ challenge, now }] : []
  })
  const completed = moved.find(({ now }) => now.finished && now.done === now.target)
  if (completed) return `¡Reto cumplido! ${challengeTitle(completed.challenge)}.`
  const going = moved.find(({ now }) => !now.finished)
  return going ? `${challengeTitle(going.challenge)}: ${going.now.done} de ${going.now.target}.` : null
}

const isCount = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= TARGET_MAX

export function isChallenge(value: unknown): value is Challenge {
  if (typeof value !== 'object' || value === null) return false
  const c = value as Record<string, unknown>
  if (typeof c.id !== 'string' || c.id === '' || !Number.isInteger(c.year) || !Number.isFinite(c.createdAt) || !Number.isFinite(c.updatedAt)) return false
  if (c.kind === 'series') return typeof c.series === 'string' && c.series.trim() !== ''
  if (c.kind === 'topic') return isTopic(c.topic) && isCount(c.target)
  return (c.kind === 'dusty' || c.kind === 'authors' || c.kind === 'long') && isCount(c.target)
}

const PREFIX = 'challenge:'

function parse(text: string): Challenge | null {
  try {
    const value: unknown = JSON.parse(text)
    return isChallenge(value) ? value : null
  } catch {
    return null
  }
}

export type Challenges = ReturnType<typeof createChallenges>

/** The reader's challenges, one record each in the settings store, which queues the writes. */
export function createChallenges(settings: SettingsStore, clock: () => number = Date.now) {
  let cache: { version: number; list: readonly Challenge[] } | null = null

  function all(): readonly Challenge[] {
    const version = settings.getVersion()
    if (cache?.version !== version) {
      const list = settings
        .textsWithPrefix(PREFIX)
        .map(parse)
        .filter((c): c is Challenge => c !== null)
        .sort((a, b) => a.year - b.year || a.createdAt - b.createdAt)
      cache = { version, list }
    }
    return cache.list
  }
  const get = (id: string) => all().find((c) => c.id === id)
  const put = (challenge: Challenge) => settings.setText(PREFIX + challenge.id, JSON.stringify(challenge))

  return {
    /** By year, then in the order they were taken. The same array until a setting changes. */
    all,
    get,
    add(draft: ChallengeDraft, year: number): Challenge {
      const now = clock()
      const challenge = { ...draft, id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`, year, createdAt: now, updatedAt: now }
      put(challenge)
      return challenge
    },
    /** Changes what it asks for; the day it was taken stays, so nothing already counted is lost. */
    change(id: string, draft: ChallengeDraft) {
      const current = get(id)
      if (current) put({ ...draft, id, year: current.year, createdAt: current.createdAt, updatedAt: clock() })
    },
    remove: (id: string) => settings.clear(PREFIX + id),
    /** Puts a removed one back exactly as it was (undo). */
    restore: put,
    /** Merges a backup: the newer copy wins and nothing is deleted. Returns how many changed. */
    merge(incoming: readonly Challenge[]): number {
      const newer = incoming.filter((challenge) => challenge.updatedAt > (get(challenge.id)?.updatedAt ?? -Infinity))
      newer.forEach(put)
      return newer.length
    },
  }
}
