import type { BookInfo } from '../library/book.ts'
import { buildSearchUrl, isSearchable, MAX_RESULTS, normalizeQuery, parseSearchResponse, type Volume } from './google-books.ts'
import { buildOpenLibraryUrl, parseOpenLibraryResponse } from './open-library.ts'
import { toIsbn13 } from './isbn.ts'

export class SearchError extends Error {
  override name = 'SearchError'
}

type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

const CACHE_SIZE = 50
/** Books remembered for the detail screen: a few pages of results, oldest dropped first. */
const SEEN_SIZE = 500

/**
 * A typed ISBN (10 or 13 digits, hyphens, spaces or an "ISBN" label allowed) becomes an `isbn:` query,
 * like a scanned barcode: as plain text, Google matches the digits anywhere and returns unrelated books.
 */
export function asIsbnQuery(query: string): string {
  const isbn = toIsbn13(query.trim().replace(/^isbn[:\s]*/i, ''))
  return isbn ? `isbn:${isbn}` : query
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

/**
 * Book search: Google Books first (fast, rich data), Open Library when Google fails
 * (keyless quota is shared per IP and often answers 429). Recent queries are cached in an LRU,
 * and every result is remembered by id so the detail screen opens instantly.
 */
export function createSearchClient(fetchFn: FetchLike, options: { googleApiKey?: string } = {}) {
  const cache = new Map<string, BookInfo[]>()
  const seen = new Map<string, BookInfo>()

  async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
    const response = await fetchFn(url, { signal })
    if (!response.ok) throw new SearchError(`Search responded ${response.status}`)
    return response.json()
  }

  async function fetchBooks(query: string, signal?: AbortSignal): Promise<BookInfo[]> {
    const googleUrl = buildSearchUrl(query, options.googleApiKey)
    if (!googleUrl) return []
    const openLibrary = async () => {
      try {
        const body = await fetchJson(buildOpenLibraryUrl(query, MAX_RESULTS), signal)
        return parseOpenLibraryResponse(body as Parameters<typeof parseOpenLibraryResponse>[0])
      } catch (fallbackError) {
        if (isAbort(fallbackError)) throw fallbackError
        throw new SearchError('No search provider answered', { cause: fallbackError })
      }
    }
    let books: BookInfo[]
    try {
      books = parseSearchResponse((await fetchJson(googleUrl, signal)) as { items?: Volume[] })
    } catch (error) {
      if (isAbort(error)) throw error
      return openLibrary()
    }
    // Google misses many editions (scanned barcodes especially); Open Library often has them.
    return books.length === 0 && /^isbn:/i.test(query.trim()) ? openLibrary() : books
  }

  return {
    async search(typed: string, signal?: AbortSignal): Promise<BookInfo[]> {
      const query = asIsbnQuery(typed)
      if (!isSearchable(query)) return []
      const key = normalizeQuery(query)
      const cached = cache.get(key)
      if (cached) {
        cache.delete(key)
        cache.set(key, cached)
        return cached
      }
      const found = await fetchBooks(query, signal)
      // A scanned ISBN identifies the edition even when the provider does not return it.
      const scanned = key.match(/^isbn:(\d{13})$/)?.[1]
      const books = scanned ? found.map((b) => (b.isbn ? b : { ...b, isbn: scanned })) : found
      cache.set(key, books)
      if (cache.size > CACHE_SIZE) {
        const oldest = cache.keys().next().value
        if (oldest !== undefined) cache.delete(oldest)
      }
      for (const book of books) {
        seen.delete(book.id)
        seen.set(book.id, book)
      }
      while (seen.size > SEEN_SIZE) {
        const oldest = seen.keys().next().value
        if (oldest === undefined) break
        seen.delete(oldest)
      }
      return books
    },
    /** Lets the detail screen open a book that came from elsewhere, such as the next one of a series. */
    remember: (book: BookInfo) => void seen.set(book.id, book),
    /** A book that appeared in a previous search result. */
    remembered: (id: string): BookInfo | undefined => seen.get(id),
  }
}
