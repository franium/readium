import { normalizeKey, type BookInfo } from '../library/book.ts'
import { bareTitle, titleParts, type Series } from '../library/series.ts'
import { cataloguePlace, numberSeries, ownPlace, type CatalogueVolume, type Numbering, type OwnedVolume } from '../library/series-numbering.ts'
import type { MissingVolumes } from './catalog-facts.ts'
import { normalizeTitle, type HardcoverTokens } from './community-rating.ts'
import { toIsbn13 } from './isbn.ts'
import { withTimeout } from './timeout.ts'

type FetchInit = { signal?: AbortSignal; method?: string; headers?: Record<string, string>; body?: string }
type FetchLike = (url: string, init?: FetchInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>

const TIMEOUT_MS = 15_000

/** Searches for one book, when its title joins several: each costs a request. */
const MAX_TITLES = 4

const HARDCOVER = 'https://api.hardcover.app/v1/graphql'

// Each query has one top-level field: each one costs a token of the user's Hardcover limit.
const SERIES_FIELDS = `book_series(where: { compilation: { _eq: false } }) { position featured series { id canonical_id name } }`

/** The series of the reader's own editions, every ISBN of the series in one request. */
const BY_ISBN = `query SeriesByIsbn($isbns: [String!]!) {
  editions(where: { isbn_13: { _in: $isbns } }, limit: 20) { isbn_13 book { title ${SERIES_FIELDS} } }
}`

/** Translations without a known ISBN: the work, searched by title and author. */
const SEARCH = `query SeriesBySearch($query: String!) {
  search(query: $query, query_type: "Book", per_page: 10, page: 1) { results }
}`

const BY_ID = `query SeriesOfBook($id: Int!) {
  books(where: { id: { _eq: $id } }, limit: 1) { title ${SERIES_FIELDS} }
}`

/**
 * Every volume of a series, one per place (the most read work when there are several), without
 * collections, merged duplicates or parts of a book. Each with its most read editions and their language,
 * to pick the Spanish one: filtering by language in the query matched none.
 */
const VOLUMES = `query SeriesVolumes($id: Int!) {
  series(where: { id: { _eq: $id } }, limit: 1) {
    book_series(
      where: { compilation: { _eq: false }, book: { canonical_id: { _is_null: true }, is_partial_book: { _eq: false } } }
      distinct_on: position
      order_by: [{ position: asc }, { book: { users_count: desc } }]
    ) {
      position
      book {
        id
        title
        release_year
        pages
        image { url }
        contributions(limit: 1) { author { name } }
        editions(order_by: { users_count: desc }, limit: 50) {
          title
          isbn_13
          pages
          release_year
          image { url }
          language { language }
        }
      }
    }
  }
}`

type SeriesEntry = { position?: number | null; featured?: boolean | null; series?: { id?: number | null; canonical_id?: number | null; name?: string | null } | null }
type Work = { title?: string | null; book_series?: SeriesEntry[] }
type Image = { url?: string | null } | null
type Edition = {
  title?: string | null
  isbn_13?: string | null
  pages?: number | null
  release_year?: number | null
  image?: Image
  language?: { language?: string | null } | null
}

/** "Spanish", "Spanish; Castilian", "Español"... however Hardcover names it. */
const isSpanish = (edition: Edition) => /spanish|castilian|espa[nñ]ol|castellano/i.test(edition.language?.language ?? '')
type VolumeEntry = {
  position?: number | null
  book?: {
    id?: number | null
    title?: string | null
    release_year?: number | null
    pages?: number | null
    image?: Image
    contributions?: { author?: { name?: string | null } | null }[] | null
    editions?: Edition[] | null
  } | null
}
type SearchHit = { document?: { id?: string | number; title?: string; alternative_titles?: string[]; author_names?: string[] } }

export type { OwnedVolume }

/** What Hardcover says of a book: the work's own title, usually the original one, and its series. */
export type HardcoverWork = { title: string | null; series: Series | null }

/**
 * The series the reader's volume is in. A work can be in several (a saga and its wider
 * universe): the one where it has the reader's place wins, then the one Hardcover features.
 */
function pickEntry(entries: readonly SeriesEntry[], position: number | null): SeriesEntry | undefined {
  const score = (e: SeriesEntry) => (position !== null && e.position === position ? 2 : 0) + (e.featured ? 1 : 0)
  return [...entries].filter((e) => e.series?.id).sort((a, b) => score(b) - score(a))[0]
}

/** Hardcover's id of that series. */
export function pickSeries(entries: readonly SeriesEntry[], position: number | null): number | null {
  const best = pickEntry(entries, position)
  return best?.series?.canonical_id ?? best?.series?.id ?? null
}

/** A volume as a book Readium can save: in Spanish when Hardcover has that edition, else as published. */
export function toVolume(entry: VolumeEntry): { position: number; book: BookInfo } | null {
  const book = entry.book
  const position = entry.position
  // Stories in between (2.5) are not volumes of their own.
  if (!book?.id || !book.title || typeof position !== 'number' || !Number.isInteger(position) || position < 1) return null
  // The most read Spanish edition, with a title: the order is Hardcover's, by readers.
  const spanish = book.editions?.find((e) => isSpanish(e) && e.title)
  const author = book.contributions?.[0]?.author?.name
  return {
    position,
    book: {
      id: `hardcover:${book.id}`,
      title: spanish?.title || book.title,
      authors: author ? [author] : [],
      coverUrl: spanish?.image?.url || book.image?.url || null,
      publishedYear: spanish?.release_year ?? book.release_year ?? null,
      pageCount: spanish?.pages ?? book.pages ?? null,
      // Hardcover's synopsis is in English: the Spanish one is filled in when the book is saved.
      description: null,
      isbn: toIsbn13(spanish?.isbn_13 ?? undefined),
    },
  }
}

/**
 * The volumes of a series the reader lacks, by place; only whole-numbered ones count. Hardcover also lists
 * the ones announced: a volume without a year, or with a later one, is counted apart as not out yet.
 */
export function missingFrom(entries: readonly VolumeEntry[], owned: readonly number[], limit: number, year: number): MissingVolumes {
  const missing = entries.flatMap((entry) => toVolume(entry) ?? []).filter((v) => !owned.includes(v.position))
  const out = missing.filter((v) => v.book.publishedYear !== null && v.book.publishedYear <= year)
  const upcoming = missing.length - out.length
  return { total: out.length, volumes: out.slice(0, limit), ...(upcoming > 0 && { upcoming }) }
}

/** The volumes as the numbering needs them, by the year of the work and with every title they go by. */
const listed = (entries: readonly VolumeEntry[]): CatalogueVolume[] =>
  entries.flatMap(({ position, book }) =>
    typeof position !== 'number' || !book?.title
      ? []
      : [{
          position,
          year: book.release_year ?? null,
          pages: book.pages ?? null,
          titles: [book.title, ...(book.editions ?? []).flatMap((e) => e.title ?? [])],
          isbns: (book.editions ?? []).flatMap((e) => toIsbn13(e.isbn_13 ?? undefined) ?? []),
        }],
  )

/** The search hit that is this book: same author, and its title or one of its other titles. */
export function bookIdFromSearch(hits: readonly SearchHit[], volume: Pick<OwnedVolume, 'title' | 'authors'>): number | null {
  const title = normalizeTitle(volume.title)
  const authors = volume.authors.map(normalizeTitle).filter(Boolean)
  for (const { document: doc } of hits) {
    if (!doc?.id) continue
    const titles = [doc.title ?? '', ...(doc.alternative_titles ?? [])].map(normalizeTitle)
    if (titles.includes(title) && (doc.author_names ?? []).some((a) => authors.includes(normalizeTitle(a)))) return Number(doc.id)
  }
  return null
}

/**
 * The hit with one of these exact titles, or with one after a colon. Unlike `bookIdFromSearch`, what comes
 * before a colon does not count: it may name the series, and so be shared by all its volumes.
 */
export function volumeIdFromSearch(hits: readonly SearchHit[], title: string, authors: readonly string[]): number | null {
  const wanted = normalizeKey(title)
  const by = authors.map(normalizeKey).filter(Boolean)
  for (const { document: doc } of hits) {
    if (!doc?.id || !(doc.author_names ?? []).some((a) => by.includes(normalizeKey(a)))) continue
    const titles = [doc.title ?? '', ...(doc.alternative_titles ?? [])].flatMap((t) => [t, bareTitle(t), ...titleParts(t).own])
    if (titles.some((t) => normalizeKey(t) === wanted)) return Number(doc.id)
  }
  return null
}

export class HardcoverSeriesError extends Error {
  override name = 'HardcoverSeriesError'
}

/** The missing volumes of a series from Hardcover, which knows sagas better than Open Library. */
export function createHardcoverSeriesClient(fetchFn: FetchLike, tokens: HardcoverTokens) {
  async function query<T>(token: string, text: string, variables: Record<string, unknown>): Promise<T> {
    const body = await withTimeout(TIMEOUT_MS, async (signal) => {
      const response = await fetchFn(HARDCOVER, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ query: text, variables }),
        signal,
      })
      if (!response.ok) throw new Error('Hardcover answered with an error')
      return (await response.json()) as { data?: T; errors?: unknown }
    }).catch((cause: unknown) => {
      throw new HardcoverSeriesError('Hardcover did not answer', { cause })
    })
    // GraphQL reports failures (expired token, missing scope, limits) with a 200 and an errors list.
    if (body.errors || !body.data) throw new HardcoverSeriesError('Hardcover rejected the series lookup')
    return body.data
  }

  async function seriesId(token: string, owned: readonly OwnedVolume[]): Promise<number | null> {
    const isbns = [...new Set(owned.flatMap((v) => (v.isbn ? [v.isbn] : [])))]
    if (isbns.length > 0) {
      const data = await query<{ editions?: { isbn_13?: string | null; book?: Work | null }[] }>(token, BY_ISBN, { isbns })
      for (const edition of data.editions ?? []) {
        const position = owned.find((v) => v.isbn === edition.isbn_13)?.position ?? null
        const id = pickSeries(edition.book?.book_series ?? [], position)
        if (id) return id
      }
    }
    // By title, only the first volume: each search and each book cost a request.
    const first = owned.find((v) => v.authors.length > 0)
    if (!first) return null
    const bookId = bookIdFromSearch(await search(token, normalizeTitle(first.title), first.authors), first)
    return bookId ? pickSeries((await workById(token, bookId))?.book_series ?? [], first.position) : null
  }

  async function search(token: string, title: string, authors: readonly string[]): Promise<SearchHit[]> {
    const found = await query<{ search?: { results?: { hits?: SearchHit[] } | null } | null }>(token, SEARCH, { query: `${title} ${authors[0]}` })
    return found.search?.results?.hits ?? []
  }

  /** By its title, or by each of those it joins, the volume's own first. */
  async function workByTitle(token: string, title: string, authors: readonly string[]): Promise<Work | null> {
    const { own, leading } = titleParts(title)
    for (const wanted of new Set([...own, bareTitle(title), ...leading].slice(0, MAX_TITLES))) {
      const id = volumeIdFromSearch(await search(token, normalizeKey(wanted), authors), wanted, authors)
      if (id) return workById(token, id)
    }
    return null
  }

  async function workById(token: string, bookId: number): Promise<Work | null> {
    const data = await query<{ books?: Work[] }>(token, BY_ID, { id: bookId })
    return data.books?.[0] ?? null
  }

  return {
    /**
     * The work a book is an edition of, by ISBN or else by title and author; Hardcover knows works by their
     * translated titles too. Null when it is not connected or does not know the book; rejects when it fails.
     */
    async work({ position, isbn, title, authors }: OwnedVolume): Promise<HardcoverWork | null> {
      const token = await tokens.accessToken()
      if (!token) return null
      const byIsbn = isbn ? (await query<{ editions?: { book?: Work | null }[] }>(token, BY_ISBN, { isbns: [isbn] })).editions?.[0]?.book : null
      // A translation is sometimes a work of its own there, without the series: then the title may find the real one.
      const byTitle = !byIsbn?.book_series?.length && authors.length > 0 ? await workByTitle(token, title, authors) : null
      const work = byTitle ?? byIsbn
      if (!work) return null
      const entry = pickEntry(work.book_series ?? [], position)
      const name = entry?.series?.name?.trim()
      return { title: work.title?.trim() || null, series: name ? { name, position: entry?.position ?? null } : null }
    },
    /**
     * The volumes the reader lacks; null when Hardcover is not connected or does not know the series.
     * Rejects when Hardcover fails, so the answer is not remembered.
     */
    async missing(owned: readonly OwnedVolume[], limit: number, stored: Numbering | null = null): Promise<MissingVolumes | null> {
      const token = await tokens.accessToken()
      if (!token) return null
      const id = await seriesId(token, owned.map((v) => ({ ...v, position: v.position === null ? null : cataloguePlace(stored, v.position) })))
      if (!id) return null
      const data = await query<{ series?: { book_series?: VolumeEntry[] }[] }>(token, VOLUMES, { id })
      const entries = data.series?.[0]?.book_series ?? []
      if (entries.length === 0) return null
      const { numbering, places } = numberSeries(owned, listed(entries), stored)
      const counted = entries
        .map((e) => ({ ...e, position: typeof e.position === 'number' ? ownPlace(numbering, e.position) : null }))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      return {
        ...missingFrom(counted, places.flatMap((p) => p ?? []), limit, new Date().getFullYear()),
        ...(numbering && { numbering, places }),
      }
    },
  }
}
