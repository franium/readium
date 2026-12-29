import { compareVolumes, normalizeKey, type Book } from './book.ts'
import type { Topic } from './topics.ts'

/** The saga a book belongs to and its place in it ("2", or "2.5" for a story in between). */
export type Series = {
  name: string
  position: number | null
  /** Open Library's id, when it knows the series: finds its other volumes whatever the name. */
  key?: string
}

/** What a catalogue says about a book; `null` and `[]` mean it does not say. */
export type CatalogFacts = {
  series: Series | null
  topics: Topic[]
  /** A source did not answer: what is here counts, but the book is asked about again another time. */
  partial?: true
}

/** Raise it when the lookup improves: books it left without series or topics are asked about again. */
export const CATALOG_VERSION = 5

export const SERIES_NAME_MAX = 80

/** The same series however its name is written. */
export const seriesId = (name: string) => normalizeKey(name)

export function isSeries(value: unknown): value is Series {
  if (typeof value !== 'object' || value === null) return false
  const s = value as Record<string, unknown>
  return (
    typeof s.name === 'string' &&
    s.name.trim() !== '' &&
    (s.position === null || (typeof s.position === 'number' && Number.isFinite(s.position))) &&
    (s.key === undefined || typeof s.key === 'string')
  )
}

/** Goodreads: "Dune (Dune, #1)". */
const IN_BRACKETS = /^(.*?)\s*\(([^()#;]+?),?\s*#\s*(\d+(?:\.\d+)?)[^()]*\)\s*$/
/**
 * Google Books, often: "El camino de los reyes (El Archivo de las Tormentas 1)". With no "#", the
 * name must have two words at least and the number two digits at most, so "(Edición 2020)" stays.
 */
const IN_BRACKETS_PLAIN = /^(.*?)\s*\((\p{L}[^()#;]*\s[^()#;]*?),?\s+(\d{1,2}(?:\.\d)?)\)\s*$/u
/** Some Spanish editions: "Tormenta de espadas. Canción de hielo y fuego 3." */
const AFTER_TITLE = /^(.{4,}?)\. (\p{L}[^.]*\s[^.]*?) (\d{1,2})\.?$/u
/** Others print it before: "Nacidos de la bruma 1: El imperio final". */
const BEFORE_TITLE = /^(\p{L}[^.:]*\s[^.:]*?) (\d{1,2})[.:]\s+(\p{L}.{3,})$/u
/** Numbered volumes, mostly comics: "Tokyo Ghoul, Vol. 1". */
const VOLUME = /^(.+?)[\s,–-]+(?:tom[eo]|vol(?:ume|umen)?\.?|volumen)\s*(\d{1,3})$/i

/** A title that names its series, taken apart. */
function splitTitle(title: string): { own: string; series: Series } | null {
  const text = title.trim()
  const after = text.match(IN_BRACKETS) ?? text.match(IN_BRACKETS_PLAIN) ?? text.match(AFTER_TITLE)
  const before = after ? null : text.match(BEFORE_TITLE)
  const [own, name, position] = after ? [after[1], after[2], after[3]] : [before?.[3], before?.[1], before?.[2]]
  return name && position ? { own: own?.trim() || text, series: { name: name.trim(), position: Number(position) } } : null
}

/** The series a title names next to its own. */
export const seriesFromTitle = (title: string): Series | null => splitTitle(title)?.series ?? null

function volumeFromTitle(title: string): Series | null {
  const match = title.trim().match(VOLUME)
  return match?.[1] && match[2] ? { name: match[1].trim(), position: Number(match[2]) } : null
}

/** The title on its own, without the series or the volume number some sources add. */
export function bareTitle(title: string): string {
  const own = splitTitle(title)?.own ?? title.trim()
  return volumeFromTitle(own)?.name ?? own
}

/**
 * The titles inside one that joins several, "Nacidos de la bruma: El imperio final / Mistborn: The Final
 * Empire". `own` are the ones after each colon, which name the volume; `leading` those before, which may
 * name the whole series instead. Both empty for a plain title.
 */
export function titleParts(title: string): { own: string[]; leading: string[] } {
  const halves = bareTitle(title).split(/\s+\/\s+/).map((half) => half.split(/:\s*/).map((part) => part.trim()).filter(Boolean))
  if (halves.length === 1 && (halves[0]?.length ?? 0) < 2) return { own: [], leading: [] }
  return {
    own: halves.flatMap((parts) => parts.at(-1) ?? []),
    leading: halves.flatMap((parts) => (parts.length > 1 ? (parts[0] ?? []) : [])),
  }
}

/** "n.º 2", or nothing without a position. */
/** The title without the series in brackets, for where the series is already said next to it. */
export const titleInSeries = (title: string, series: Series | null | undefined): string =>
  series && seriesFromTitle(title) ? bareTitle(title) : title

export const volumeLabel = (series: Pick<Series, 'position'>): string | null =>
  series.position === null ? null : `n.º ${String(series.position).replace('.', ',')}`

const CHOICES = 5

/** The volume numbers one tap away: 1 to 5, 6 to 10... whichever five the position falls in. */
export function positionChoices(position: number | null): number[] {
  const block = Math.max(0, Math.floor((Math.floor(position ?? 1) - 1) / CHOICES))
  return Array.from({ length: CHOICES }, (_, index) => block * CHOICES + index + 1)
}

export type SeriesGroup = { id: string; name: string; key: string | undefined; books: Book[] }

const byName = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

/** The library's series by name, each with its books in reading order. */
export function seriesGroups(books: readonly Book[]): SeriesGroup[] {
  const groups = new Map<string, SeriesGroup>()
  for (const book of books) {
    if (!book.series) continue
    const id = seriesId(book.series.name)
    const group = groups.get(id)
    if (!group) groups.set(id, { id, name: book.series.name, key: book.series.key, books: [book] })
    else {
      group.books.push(book)
      group.key ??= book.series.key
    }
  }
  for (const group of groups.values()) group.books.sort(compareVolumes)
  return [...groups.values()].sort((a, b) => byName.compare(a.name, b.name))
}

/** Opened at least once, whether or not it was finished. */
const isBegun = ({ shelf, pastReads }: Book) => shelf !== 'want' || pastReads.length > 0

/**
 * Where the reader is with a series: `waiting`, with no volume opened yet, however many there are;
 * `upToDate`, with every book of it in the library read; or `begun`, anywhere in between.
 */
export function seriesStage({ books }: { books: readonly Book[] }): 'begun' | 'waiting' | 'upToDate' {
  if (books.every((b) => b.shelf === 'read')) return 'upToDate'
  return books.some(isBegun) ? 'begun' : 'waiting'
}

export type SeriesProgress = {
  id: string
  name: string
  /** The furthest volume read. */
  position: number
  /** Its title, in the reader's own edition: the name of the series is often in English. */
  after: string
  finishedAt: number
  /** The following volume, waiting on "Por leer"; null when it is not in the library. */
  next: Book | null
  key: string | undefined
}

/** A saga left alone for longer than this is no longer news. */
const FRESH_MS = 365 * 24 * 60 * 60 * 1000

/**
 * Series the reader is in the middle of and could go on with, the latest first. Leaves out those
 * with a volume in their hands, and those whose next volume is neither here nor possible to look up.
 */
export function seriesProgress(books: readonly Book[], now: number): SeriesProgress[] {
  return seriesGroups(books)
    .flatMap((group): SeriesProgress[] => {
      if (group.books.some((b) => b.shelf === 'reading')) return []
      const numbered = group.books.filter((b) => typeof b.series?.position === 'number')
      const last = numbered.filter((b) => b.shelf === 'read').at(-1)
      const position = last?.series?.position
      if (!last?.finishedAt || typeof position !== 'number' || now - last.finishedAt > FRESH_MS) return []
      // The volume right after, or a story in between; a later one would skip a book.
      const follows = numbered.filter((b) => {
        const p = b.series?.position ?? 0
        return p > position && p <= position + 1
      })
      const next = follows.find((b) => b.shelf === 'want') ?? null
      if (!next && (follows.length > 0 || !group.key)) return []
      return [{ id: group.id, name: group.name, position, after: titleInSeries(last.title, last.series), finishedAt: last.finishedAt, next, key: group.key }]
    })
    .sort((a, b) => b.finishedAt - a.finishedAt)
}

/**
 * Fills the series and topics the book does not have from what a catalogue says. Whatever the
 * reader set stays, "none" included, and it does not count as an edit (`updatedAt`). The name
 * comes from the rest of the series in the library, else from the title, else from the catalogue.
 */
export function withCatalogFacts(book: Book, facts: CatalogFacts, library: readonly Book[]): Book {
  const next: Book = facts.partial ? { ...book } : { ...book, catalogVersion: CATALOG_VERSION }
  if (book.series === undefined) {
    const titled = seriesFromTitle(book.title)
    const key = facts.series?.key
    const sibling = key ? library.find((b) => b.id !== book.id && b.series?.key === key)?.series : undefined
    const volume = volumeFromTitle(book.title)
    // Numbered volumes are a series by themselves, but "The Lady of the Lake, vol. 2" is half of a book in another.
    const numbered = volume && (!facts.series || seriesId(facts.series.name) === seriesId(volume.name)) ? volume : null
    const series = titled ?? numbered ?? facts.series
    if (series) next.series = { name: sibling?.name ?? series.name, position: series.position, ...(key && { key }) }
  }
  // A series known without Open Library's id takes it when the catalogue's is the same one: same name, or
  // same volume (the name is often in another language). The id finds the volumes still missing.
  const key = facts.series?.key
  const own = book.series
  if (own && !own.key && key && facts.series) {
    const same = seriesId(own.name) === seriesId(facts.series.name) || (own.position !== null && own.position === facts.series.position)
    if (same) next.series = { ...own, key }
  }
  if (book.topics === undefined && facts.topics.length > 0) next.topics = facts.topics
  return next
}

/**
 * Puts books in a series, existing or new, and returns the ones that change. With `numbered` they
 * take the numbers that follow its other volumes, in the order given; otherwise each keeps the
 * number it has in that series or in its title.
 */
export function withSeries(library: readonly Book[], ids: readonly string[], name: string, numbered: boolean): Book[] {
  const id = seriesId(name)
  const group = seriesGroups(library).find((g) => g.id === id)
  const others = (group?.books ?? []).filter((b) => !ids.includes(b.id)).map((b) => b.series?.position ?? 0)
  const first = Math.floor(Math.max(0, ...others)) + 1
  const byId = new Map(library.map((book) => [book.id, book]))
  return ids
    .flatMap((bookId) => byId.get(bookId) ?? [])
    .flatMap((book, index) => {
      const titled = seriesFromTitle(book.title) ?? volumeFromTitle(book.title)
      const known = [book.series, titled].find((s) => s && seriesId(s.name) === id)?.position ?? null
      const series: Series = {
        name: group?.name ?? name.trim(),
        position: numbered ? first + index : known,
        ...(group?.key && { key: group.key }),
      }
      const same = book.series?.name === series.name && book.series.position === series.position && book.series.key === series.key
      return same ? [] : [{ ...book, series }]
    })
}

/**
 * The series of a book once its name is corrected, number included. Null when the name is that of
 * another book's series, or the book has none yet: then the book joins it with `withSeries`.
 */
export function respelledSeries(library: readonly Book[], book: Book, name: string): Series | null {
  const id = seriesId(name)
  if (!book.series || library.some((b) => b.id !== book.id && b.series && seriesId(b.series.name) === id)) return null
  const { position, key } = book.series
  return { name: name.trim(), position, ...(key && seriesId(book.series.name) === id && { key }) }
}

/**
 * Numbers the books of a series in the order given and returns the ones that change. The numbers
 * already in use are dealt out again, so a volume missing from the library keeps its gap; books
 * without one, or sharing it, add the lowest whole numbers still free.
 */
export function withOrder(library: readonly Book[], ids: readonly string[]): Book[] {
  const byId = new Map(library.map((book) => [book.id, book]))
  const ordered = ids.flatMap((id) => {
    const book = byId.get(id)
    return book?.series ? [{ book, series: book.series }] : []
  })
  const numbers = new Set(ordered.flatMap(({ series }) => series.position ?? []))
  for (let free = 1; numbers.size < ordered.length; free += 1) numbers.add(free)
  const inOrder = [...numbers].sort((a, b) => a - b)
  return ordered.flatMap(({ book, series }, index) => {
    const position = inOrder[index] ?? null
    return series.position === position ? [] : [{ ...book, series: { ...series, position } }]
  })
}
