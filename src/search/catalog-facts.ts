import { normalizeKey, type Book, type BookInfo } from '../library/book.ts'
import { bareTitle, type CatalogFacts, type Series } from '../library/series.ts'
import { topicsFromSubjects } from '../library/topics.ts'
import { toIsbn13 } from './isbn.ts'

/** Fetches and parses JSON; rejects when offline or on an error status. */
export type GetJson = (url: string) => Promise<unknown>

const HOST = 'https://openlibrary.org'
const FIELDS = 'key,title,author_name,subject,series_key,series_name,series_position,editions,editions.title'

type Doc = {
  key?: string
  title?: string
  author_name?: string[]
  subject?: string[]
  series_key?: string[]
  series_name?: string[]
  series_position?: string[]
  editions?: { docs?: { title?: string }[] }
}

export async function searchDocs(getJson: GetJson, q: string, limit: number): Promise<Doc[]> {
  const params = new URLSearchParams({ q, limit: String(limit), fields: FIELDS })
  return ((await getJson(`${HOST}/search.json?${params.toString()}`)) as { docs?: Doc[] } | null)?.docs ?? []
}

const positionOf = (text: string | undefined): number | null => {
  const value = Number.parseFloat(text ?? '')
  return Number.isFinite(value) ? value : null
}

function seriesOf(doc: Doc): Series | null {
  const name = doc.series_name?.[0]?.trim()
  const key = doc.series_key?.[0]
  if (name) return { name, position: positionOf(doc.series_position?.[0]), ...(key && { key }) }
  // Older records only tag it: "series:The Mistborn Saga".
  const tagged = doc.subject?.find((s) => /^series:/i.test(s))?.slice('series:'.length).replace(/_/g, ' ').trim()
  return tagged ? { name: tagged, position: null } : null
}

const factsOf = (doc: Doc): CatalogFacts => ({ series: seriesOf(doc), topics: topicsFromSubjects(doc.subject ?? []) })

/** The first answer for each thing: works are often duplicated, and the copies say little or nothing. */
const combine = (docs: readonly Doc[]): CatalogFacts => {
  const facts = docs.map(factsOf)
  return {
    // One with Open Library's id is worth more: without it, the missing volumes cannot be found.
    series: facts.find((f) => f.series?.key)?.series ?? facts.find((f) => f.series)?.series ?? null,
    topics: facts.find((f) => f.topics.length > 0)?.topics ?? [],
  }
}

/** Every title a work goes by; some editions carry two, "Criaturas luminosas / Remarkably Bright Creatures". */
export const titlesOf = (doc: Doc): string[] =>
  [doc.title, ...(doc.editions?.docs ?? []).map((e) => e.title)].flatMap((title) => (title ? [title, ...title.split(' / ')] : []))

/**
 * The series and topics Open Library has for a book. It files every translation under one work, so a
 * Spanish title is recognised through the edition that matched. Finds nothing rather than another book.
 */
export async function fetchCatalogFacts(
  book: Pick<Book, 'title' | 'authors' | 'isbn'>,
  getJson: GetJson,
): Promise<CatalogFacts> {
  const byIsbn = book.isbn ? await searchDocs(getJson, `isbn:${book.isbn}`, 1) : []
  const facts = combine(byIsbn)
  if (facts.series && facts.topics.length > 0) return facts
  const title = bareTitle(book.title)
  const author = book.authors[0]
  const docs = await searchDocs(getJson, author ? `${title} ${author}` : title, 5)
  const wanted = normalizeKey(title)
  return combine([...byIsbn, ...docs.filter((doc) => titlesOf(doc).some((t) => normalizeKey(t) === wanted))])
}

export type Edition = { title?: string; languages?: { key?: string }[]; covers?: number[]; isbn_13?: string[]; number_of_pages?: number }

/** The work as a book, in its Spanish edition when there is one. */
async function inSpanish(doc: Doc, getJson: GetJson): Promise<BookInfo | null> {
  const workId = doc.key?.split('/').pop()
  if (!doc.title || !workId) return null
  const body = (await getJson(`${HOST}/works/${workId}/editions.json?limit=100`)) as { entries?: Edition[] } | null
  const spanish = (body?.entries ?? []).filter((e) => e.title && e.languages?.some((l) => l.key === '/languages/spa'))
  const cover = (edition: Edition | undefined) => edition?.covers?.find((id) => id > 0)
  const edition = spanish.find(cover) ?? spanish[0]
  const coverId = cover(edition) ?? (body?.entries ?? []).map(cover).find((id) => id !== undefined)
  return {
    id: `ol:${workId}`,
    title: edition?.title ?? doc.title,
    authors: doc.author_name?.slice(0, 1) ?? [],
    publishedYear: null,
    pageCount: edition?.number_of_pages ?? null,
    description: null,
    coverUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : null,
    isbn: toIsbn13(edition?.isbn_13?.[0]),
  }
}

/** The volume that follows `position` in a series, in Spanish when there is such an edition; null after the last. */
export async function fetchNextVolume(seriesKey: string, position: number, getJson: GetJson): Promise<BookInfo | null> {
  const next = (await searchDocs(getJson, `series_key:${seriesKey}`, 100))
    .map((doc) => ({ doc, at: positionOf(doc.series_position?.[0]) }))
    .filter(({ at }) => at !== null && at > position && at <= position + 1)
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))[0]?.doc
  return next ? inSpanish(next, getJson) : null
}

export type MissingVolumes = {
  /** Every whole-numbered volume the reader does not have, as far as Open Library knows. */
  total: number
  /** The first of them, in reading order. */
  volumes: { position: number; book: BookInfo }[]
  /** Volumes announced but not out yet, apart from `total`; only Hardcover lists them. */
  upcoming?: number
}

/** Works in two sagas list both: where this one is among them. */
export const seriesIndex = (doc: Pick<Doc, 'series_key'>, seriesKey: string): number => Math.max(0, doc.series_key?.indexOf(seriesKey) ?? 0)

/** The place of a work in one series. Stories in between and omnibuses do not count. */
function volumeIn(doc: Doc, seriesKey: string): number | null {
  const text = doc.series_position?.[seriesIndex(doc, seriesKey)]?.trim() ?? ''
  return /^[1-9]\d*$/.test(text) ? Number(text) : null
}

/** Every whole-numbered volume Open Library knows of a series, with its title: one request, no lookups per volume. */
export async function fetchSeriesVolumes(seriesKey: string, getJson: GetJson): Promise<Map<number, string>> {
  const volumes = new Map<number, string>()
  for (const doc of await searchDocs(getJson, `series_key:${seriesKey}`, 100)) {
    const position = volumeIn(doc, seriesKey)
    if (position !== null && doc.title && !volumes.has(position)) volumes.set(position, doc.title)
  }
  return volumes
}

/** Volumes looked up at once: Open Library turns away longer bursts. */
const AT_ONCE = 5

/** The volumes of a series that are not among the `owned` ones; only the first `limit` are looked up in full. */
export async function fetchMissingVolumes(
  seriesKey: string,
  owned: readonly number[],
  getJson: GetJson,
  limit: number,
): Promise<MissingVolumes> {
  const missing = new Map<number, Doc>()
  for (const doc of await searchDocs(getJson, `series_key:${seriesKey}`, 100)) {
    const position = volumeIn(doc, seriesKey)
    // Works are often duplicated: the first one is the most relevant.
    if (position !== null && doc.title && doc.key && !owned.includes(position) && !missing.has(position)) missing.set(position, doc)
  }
  const inOrder = [...missing].sort(([a], [b]) => a - b)
  const wanted = inOrder.slice(0, limit)
  const volumes: { position: number; book: BookInfo | null }[] = []
  for (let from = 0; from < wanted.length; from += AT_ONCE) {
    const some = wanted.slice(from, from + AT_ONCE)
    volumes.push(...(await Promise.all(some.map(async ([position, doc]) => ({ position, book: await inSpanish(doc, getJson) })))))
  }
  return { total: inOrder.length, volumes: volumes.flatMap(({ position, book }) => (book ? [{ position, book }] : [])) }
}
