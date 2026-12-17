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

async function searchDocs(getJson: GetJson, q: string, limit: number): Promise<Doc[]> {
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
    series: facts.find((f) => f.series)?.series ?? null,
    topics: facts.find((f) => f.topics.length > 0)?.topics ?? [],
  }
}

/** Every title a work goes by; some editions carry two, "Criaturas luminosas / Remarkably Bright Creatures". */
const titlesOf = (doc: Doc): string[] =>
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

type Edition = { title?: string; languages?: { key?: string }[]; covers?: number[]; isbn_13?: string[]; number_of_pages?: number }

/** The volume that follows `position` in a series, in Spanish when there is such an edition; null after the last. */
export async function fetchNextVolume(seriesKey: string, position: number, getJson: GetJson): Promise<BookInfo | null> {
  const next = (await searchDocs(getJson, `series_key:${seriesKey}`, 100))
    .map((doc) => ({ doc, at: positionOf(doc.series_position?.[0]) }))
    .filter(({ at }) => at !== null && at > position && at <= position + 1)
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0))[0]?.doc
  const workId = next?.key?.split('/').pop()
  if (!next?.title || !workId) return null
  const body = (await getJson(`${HOST}/works/${workId}/editions.json?limit=100`)) as { entries?: Edition[] } | null
  const spanish = (body?.entries ?? []).filter((e) => e.title && e.languages?.some((l) => l.key === '/languages/spa'))
  const cover = (edition: Edition | undefined) => edition?.covers?.find((id) => id > 0)
  const edition = spanish.find(cover) ?? spanish[0]
  const coverId = cover(edition) ?? (body?.entries ?? []).map(cover).find((id) => id !== undefined)
  return {
    id: `ol:${workId}`,
    title: edition?.title ?? next.title,
    authors: next.author_name?.slice(0, 1) ?? [],
    publishedYear: null,
    pageCount: edition?.number_of_pages ?? null,
    description: null,
    coverUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : null,
    isbn: toIsbn13(edition?.isbn_13?.[0]),
  }
}
