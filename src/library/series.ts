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

/** Goodreads appends the series to titles: "Dune (Dune, #1)". */
export function seriesFromTitle(title: string): Series | null {
  const match = title.match(/\(([^()#;]+?),?\s*#\s*(\d+(?:\.\d+)?)[^()]*\)\s*$/)
  return match?.[1] && match[2] ? { name: match[1].trim(), position: Number(match[2]) } : null
}

/** The title without the series Goodreads appends. */
export const bareTitle = (title: string): string =>
  seriesFromTitle(title) ? title.replace(/\s*\([^()]*\)\s*$/, '').trim() : title.trim()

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
export function withCatalogFacts(book: Book, facts: CatalogFacts, library: readonly Book[], now: number): Book {
  const next: Book = { ...book, cataloguedAt: now }
  if (book.series === undefined) {
    const titled = seriesFromTitle(book.title)
    const key = facts.series?.key
    const sibling = key ? library.find((b) => b.id !== book.id && b.series?.key === key)?.series : undefined
    const series = titled ?? facts.series
    if (series) next.series = { name: sibling?.name ?? series.name, position: series.position, ...(key && { key }) }
  }
  if (book.topics === undefined && facts.topics.length > 0) next.topics = facts.topics
  return next
}
