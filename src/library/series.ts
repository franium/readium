import { normalizeKey, type Book } from './book.ts'
import type { Topic } from './topics.ts'

/** The saga a book belongs to and its place in it ("2", or "2.5" for a story in between). */
export type Series = {
  name: string
  position: number | null
  /** Open Library's id, when it knows the series: finds its other volumes whatever the name. */
  key?: string
}

/** What a catalogue says about a book; `null` and `[]` mean it does not say. */
export type CatalogFacts = { series: Series | null; topics: Topic[] }

/** Raise it when the lookup improves: books it left without series or topics are asked about again. */
export const CATALOG_VERSION = 1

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
/** Some Spanish editions: "Tormenta de espadas. Canción de hielo y fuego 3." */
const AFTER_TITLE = /^(.{4,}?)\. (\p{L}[^.]*\s[^.]*?) (\d{1,2})\.?$/u
/** Numbered volumes, mostly comics: "Tokyo Ghoul, Vol. 1". */
const VOLUME = /^(.+?)[\s,–-]+(?:tom[eo]|vol(?:ume|umen)?\.?|volumen)\s*(\d{1,3})$/i

/** The series a title names next to its own. */
export function seriesFromTitle(title: string): Series | null {
  const match = title.trim().match(IN_BRACKETS) ?? title.trim().match(AFTER_TITLE)
  return match?.[2] && match[3] ? { name: match[2].trim(), position: Number(match[3]) } : null
}

function volumeFromTitle(title: string): Series | null {
  const match = title.trim().match(VOLUME)
  return match?.[1] && match[2] ? { name: match[1].trim(), position: Number(match[2]) } : null
}

/** The title on its own, without the series or the volume number some sources add. */
export function bareTitle(title: string): string {
  const own = (title.trim().match(IN_BRACKETS) ?? title.trim().match(AFTER_TITLE))?.[1]?.trim() || title.trim()
  return volumeFromTitle(own)?.name ?? own
}

/** "n.º 2", or nothing without a position. */
export const volumeLabel = (series: Pick<Series, 'position'>): string | null =>
  series.position === null ? null : `n.º ${String(series.position).replace('.', ',')}`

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
  const position = (book: Book) => book.series?.position ?? Infinity
  for (const group of groups.values()) {
    // Infinity - Infinity is NaN: two unnumbered volumes go by title.
    group.books.sort((a, b) => (position(a) === position(b) ? byName.compare(a.title, b.title) : position(a) - position(b)))
  }
  return [...groups.values()].sort((a, b) => byName.compare(a.name, b.name))
}

export type SeriesProgress = {
  id: string
  name: string
  /** The furthest volume read. */
  position: number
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
      return [{ id: group.id, name: group.name, position, finishedAt: last.finishedAt, next, key: group.key }]
    })
    .sort((a, b) => b.finishedAt - a.finishedAt)
}

/**
 * Fills the series and topics the book does not have from what a catalogue says. Whatever the
 * reader set stays, "none" included, and it does not count as an edit (`updatedAt`). The name
 * comes from the rest of the series in the library, else from the title, else from the catalogue.
 */
export function withCatalogFacts(book: Book, facts: CatalogFacts, library: readonly Book[]): Book {
  const next: Book = { ...book, catalogVersion: CATALOG_VERSION }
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
