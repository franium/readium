import type { BookInfo } from '../library/book.ts'
import { buildSearchUrl, isSearchable, MAX_RESULTS, normalizeQuery, parseSearchResponse, type Volume } from './google-books.ts'
import { fromGoogle, fromOpenLibrary, isSameWork, type CommunityRating } from './community-rating.ts'
import { buildOpenLibraryUrl, idOf, parseOpenLibraryResponse, type Doc } from './open-library.ts'
import { toIsbn13 } from './isbn.ts'

export class SearchError extends Error {
  override name = 'SearchError'
}

type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

const CACHE_SIZE = 50
/** Waiting for Google longer than this, Open Library is asked too. */
const PATIENCE_MS = 1500
/** A catalogue that has not answered by then is not going to. */
const TIMEOUT_MS = 8000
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
 * Book search: Google Books first (fast, rich data), Open Library when Google fails, finds nothing or is slow
 * (keyless quota is shared per IP and often answers 429). Recent queries are cached in an LRU,
 * and every result is remembered by id so the detail screen opens instantly.
 */
export function createSearchClient(fetchFn: FetchLike, options: { googleApiKey?: string; patienceMs?: number; timeoutMs?: number } = {}) {
  const { patienceMs = PATIENCE_MS, timeoutMs = TIMEOUT_MS } = options
  const cache = new Map<string, BookInfo[]>()
  const seen = new Map<string, BookInfo>()
  // Apart from the books: a saved book must not carry other readers' rating.
  const ratings = new Map<string, CommunityRating>()
  const keepRating = (id: string | null | undefined, rating: CommunityRating | null) => {
    if (id && rating) ratings.set(id, rating)
  }

  async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
    const response = await fetchFn(url, { signal })
    if (!response.ok) throw new SearchError(`Search responded ${response.status}`)
    return response.json()
  }

  /**
   * Google Books first. Open Library is asked as well when Google fails, finds nothing or keeps the reader
   * waiting: then whichever answers first with books wins. Neither may hang.
   */
  function fetchBooks(query: string, signal?: AbortSignal): Promise<BookInfo[]> {
    const googleUrl = buildSearchUrl(query, options.googleApiKey)
    if (!googleUrl) return Promise.resolve([])
    const google = new AbortController()
    const openLibrary = new AbortController()
    const timers: ReturnType<typeof setTimeout>[] = []
    const stop = () => {
      google.abort()
      openLibrary.abort()
    }
    signal?.addEventListener('abort', stop, { once: true })
    if (signal?.aborted) stop()
    // A catalogue that does not answer in time counts as failed, even if its request never ends.
    const timed = <T,>(request: Promise<T>, controller: AbortController) =>
      Promise.race([
        request,
        new Promise<never>((_, reject) =>
          timers.push(
            setTimeout(() => {
              controller.abort()
              reject(new SearchError('Search timed out'))
            }, timeoutMs),
          ),
        ),
      ])

    return new Promise<BookInfo[]>((resolve, reject) => {
      let settled = false
      let googleState: 'pending' | 'failed' | 'empty' = 'pending'
      let openLibraryState: 'idle' | 'pending' | 'failed' | 'empty' = 'idle'
      const finish = (books: BookInfo[] | null, cause?: unknown) => {
        if (settled) return
        settled = true
        for (const timer of timers) clearTimeout(timer)
        signal?.removeEventListener('abort', stop)
        // The other one is not needed any more.
        stop()
        if (books) resolve(books)
        else if (signal?.aborted || isAbort(cause)) reject(Object.assign(new Error('Search aborted'), { name: 'AbortError' }))
        else reject(new SearchError('No search provider answered', { cause }))
      }
      // Once neither can bring books any more: nothing found, or nobody answered.
      const neither = (cause?: unknown) => {
        if (googleState === 'pending' || openLibraryState === 'pending' || openLibraryState === 'idle') return
        finish(googleState === 'failed' && openLibraryState === 'failed' ? null : [], cause)
      }
      const askOpenLibrary = () => {
        if (settled || openLibraryState !== 'idle') return
        openLibraryState = 'pending'
        timed(fetchJson(buildOpenLibraryUrl(query, MAX_RESULTS), openLibrary.signal), openLibrary)
          .then((answer) => {
            const body = answer as { docs?: Doc[] } | null
            for (const doc of body?.docs ?? []) {
              keepRating(idOf(doc), fromOpenLibrary({ summary: { average: doc.ratings_average, count: doc.ratings_count } }))
            }
            return parseOpenLibraryResponse(body)
          })
          .then(
            (books) => {
              if (books.length > 0) return finish(books)
              openLibraryState = 'empty'
              neither()
            },
            (error: unknown) => {
              if (signal?.aborted || isAbort(error)) return finish(null, error)
              openLibraryState = 'failed'
              neither(error)
            },
          )
      }

      timed(fetchJson(googleUrl, google.signal), google)
        .then((answer) => {
          const body = answer as { items?: Volume[] } | null
          for (const volume of body?.items ?? []) keepRating(volume.id, fromGoogle(volume))
          return parseSearchResponse(body)
        })
        .then(
          (books) => {
            // Google misses many editions (scanned barcodes especially); Open Library often has them.
            if (books.length > 0) return finish(books)
            googleState = 'empty'
            askOpenLibrary()
            neither()
          },
          (error: unknown) => {
            if (signal?.aborted || isAbort(error)) return finish(null, error)
            googleState = 'failed'
            askOpenLibrary()
            neither(error)
          },
        )
      timers.push(setTimeout(askOpenLibrary, patienceMs))
    })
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
        ratings.delete(oldest)
      }
      return books
    },
    /** The results of a query already searched, at once; undefined when it has to be asked. */
    cached: (typed: string): BookInfo[] | undefined => cache.get(normalizeQuery(asIsbnQuery(typed))),
    /** Lets the detail screen open a book that came from elsewhere, such as the next one of a series. */
    remember: (book: BookInfo) => void seen.set(book.id, book),
    /** The rating the source sent along with a result; it costs no request. */
    rating: (id: string): CommunityRating | null => ratings.get(id) ?? null,
    /** The results that are this book, in any edition: the copy saved may not be the one a search finds. */
    editionsOf: (book: BookInfo): BookInfo[] => [...seen.values()].filter((other) => other.id === book.id || isSameWork(other, book)),
    /** A book that appeared in a previous search result. */
    remembered: (id: string): BookInfo | undefined => seen.get(id),
  }
}
