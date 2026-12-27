import type { BookInfo } from '../library/book.ts'
import { toIsbn13 } from './isbn.ts'

const ENDPOINT = 'https://www.googleapis.com/books/v1/volumes'
/** The most Google gives at once: a common title has many books before the one by an author of the reader's. */
export const MAX_RESULTS = 40
const MIN_QUERY_LENGTH = 2
/** Partial response: only what the app shows, to keep payloads small and fast. */
const FIELDS = 'items(id,volumeInfo(title,authors,language,publishedDate,pageCount,description,imageLinks/thumbnail,industryIdentifiers,averageRating,ratingsCount))'

export type Volume = {
  id?: string
  volumeInfo?: {
    title?: string
    authors?: string[]
    /** ISO 639-1, such as "es". */
    language?: string
    publishedDate?: string
    pageCount?: number
    description?: string
    imageLinks?: { thumbnail?: string }
    industryIdentifiers?: { type?: string; identifier?: string }[]
    averageRating?: number
    ratingsCount?: number
  }
}

export function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function isSearchable(query: string): boolean {
  return normalizeQuery(query).length >= MIN_QUERY_LENGTH
}

export function buildSearchUrl(query: string, apiKey?: string): string | null {
  if (!isSearchable(query)) return null
  const params = new URLSearchParams({
    q: normalizeQuery(query),
    maxResults: String(MAX_RESULTS),
    printType: 'books',
    fields: FIELDS,
  })
  if (apiKey) params.set('key', apiKey)
  return `${ENDPOINT}?${params.toString()}`
}

function coverUrl(thumbnail: string | undefined): string | null {
  if (!thumbnail) return null
  return thumbnail.replace(/^http:/, 'https:').replace(/&edge=curl/, '')
}

function publishedYear(date: string | undefined): number | null {
  const match = date?.match(/^\d{4}/)
  return match ? Number(match[0]) : null
}

export function mapVolume(volume: Volume): BookInfo | null {
  const info = volume.volumeInfo
  if (!volume.id || !info?.title) return null
  return {
    id: volume.id,
    title: info.title,
    authors: info.authors ?? [],
    publishedYear: publishedYear(info.publishedDate),
    pageCount: info.pageCount ?? null,
    description: info.description ?? null,
    coverUrl: coverUrl(info.imageLinks?.thumbnail),
    isbn: isbnOf(info.industryIdentifiers),
  }
}

function isbnOf(ids: { type?: string; identifier?: string }[] | undefined): string | null {
  const pick = (type: string) => toIsbn13(ids?.find((id) => id.type === type)?.identifier)
  return pick('ISBN_13') ?? pick('ISBN_10')
}

/**
 * The books in the order the catalogue ranked them, but those in Spanish first: the same work often
 * comes back in several languages, and the Spanish edition is the one the reader has.
 */
export function spanishFirst<T>(items: { item: T; spanish: boolean }[]): T[] {
  return [...items.filter((i) => i.spanish), ...items.filter((i) => !i.spanish)].map((i) => i.item)
}

export function parseSearchResponse(body: { items?: Volume[]; totalItems?: number } | null | undefined): BookInfo[] {
  const seen = new Set<string>()
  const books: { item: BookInfo; spanish: boolean }[] = []
  for (const volume of body?.items ?? []) {
    const book = mapVolume(volume)
    if (book && !seen.has(book.id)) {
      seen.add(book.id)
      books.push({ item: book, spanish: volume.volumeInfo?.language === 'es' })
    }
  }
  return spanishFirst(books)
}
