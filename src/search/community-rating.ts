import type { BookInfo } from '../library/book.ts'

/** Average rating other readers gave a book, and where it comes from. */
export type CommunityRating = { average: number; count: number; source: 'Open Library' | 'Google Books' | 'Hardcover' }

/** Fewer votes than this say nothing about a book, so they are not shown. */
export const MIN_VOTES = 3

type FetchInit = { signal?: AbortSignal; method?: string; headers?: Record<string, string>; body?: string }
type FetchLike = (url: string, init?: FetchInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>

/** Gives the signed-in user's Hardcover access token, or null when Hardcover is not connected. */
export type HardcoverTokens = { accessToken: () => Promise<string | null> }

const GOOGLE = 'https://www.googleapis.com/books/v1/volumes'
const OPEN_LIBRARY = 'https://openlibrary.org'
const GOOGLE_FIELDS = 'averageRating,ratingsCount'
const HARDCOVER = 'https://api.hardcover.app/v1/graphql'
// One top-level field: each one costs a token of the user's Hardcover burst limit.
const HARDCOVER_QUERY = `query RatingByIsbn($isbn: String!) {
  editions(where: { _or: [{ isbn_13: { _eq: $isbn } }, { isbn_10: { _eq: $isbn } }] }, limit: 1) {
    book { rating ratings_count }
  }
}`

type GoogleInfo = { volumeInfo?: { averageRating?: number; ratingsCount?: number } }
type OpenLibraryRatings = { summary?: { average?: number | null; count?: number } }
type HardcoverResponse = { data?: { editions?: { book?: { rating?: number | null; ratings_count?: number | null } | null }[] } }

export function fromGoogle(volume: GoogleInfo | null | undefined): CommunityRating | null {
  const average = volume?.volumeInfo?.averageRating
  const count = volume?.volumeInfo?.ratingsCount
  if (typeof average !== 'number' || typeof count !== 'number' || count < MIN_VOTES) return null
  return { average, count, source: 'Google Books' }
}

export function fromOpenLibrary(body: OpenLibraryRatings | null | undefined): CommunityRating | null {
  const average = body?.summary?.average
  const count = body?.summary?.count
  if (typeof average !== 'number' || typeof count !== 'number' || count < MIN_VOTES) return null
  return { average, count, source: 'Open Library' }
}

export function fromHardcover(body: HardcoverResponse | null | undefined): CommunityRating | null {
  const book = body?.data?.editions?.[0]?.book
  const average = book?.rating
  const count = book?.ratings_count
  if (typeof average !== 'number' || typeof count !== 'number' || count < MIN_VOTES) return null
  return { average, count, source: 'Hardcover' }
}

/** The sources rate different readers, so their averages are not mixed: the one with more votes wins. */
export function pickRating(ratings: readonly (CommunityRating | null)[]): CommunityRating | null {
  return ratings.reduce<CommunityRating | null>((best, r) => (r && (!best || r.count > best.count) ? r : best), null)
}

/** "4,2 · 1.067 valoraciones en Open Library" */
export function ratingLine(rating: CommunityRating): string {
  const average = rating.average.toFixed(1).replace('.', ',')
  const count = String(rating.count).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${average} · ${count} ${rating.count === 1 ? 'valoración' : 'valoraciones'} en ${rating.source}`
}

/**
 * Looks up a book's community rating in Google Books, Open Library and, when the user connected it, Hardcover.
 * Cached by book id and by whether Hardcover took part, so connecting Hardcover asks again.
 */
export function createRatingClient(fetchFn: FetchLike, options: { googleApiKey?: string; hardcover?: HardcoverTokens } = {}) {
  const cache = new Map<string, CommunityRating | null>()

  async function json(url: string, signal?: AbortSignal, init: Omit<FetchInit, 'signal'> = {}): Promise<unknown> {
    const response = await fetchFn(url, { ...init, signal })
    if (!response.ok) throw new Error('Rating lookup responded with an error')
    return response.json()
  }

  function withKey(url: string): string {
    return options.googleApiKey ? `${url}&key=${encodeURIComponent(options.googleApiKey)}` : url
  }

  async function google(book: BookInfo, signal?: AbortSignal): Promise<CommunityRating | null> {
    if (!book.id.startsWith('ol:')) {
      const url = withKey(`${GOOGLE}/${encodeURIComponent(book.id)}?fields=volumeInfo(${GOOGLE_FIELDS})`)
      return fromGoogle((await json(url, signal)) as GoogleInfo)
    }
    if (!book.isbn) return null
    const url = withKey(`${GOOGLE}?q=isbn:${book.isbn}&maxResults=1&fields=items(volumeInfo(${GOOGLE_FIELDS}))`)
    const body = (await json(url, signal)) as { items?: GoogleInfo[] }
    return fromGoogle(body.items?.[0])
  }

  async function openLibrary(book: BookInfo, signal?: AbortSignal): Promise<CommunityRating | null> {
    let workId = book.id.startsWith('ol:') ? book.id.slice(3) : null
    if (!workId && book.isbn) {
      const body = (await json(`${OPEN_LIBRARY}/search.json?isbn=${book.isbn}&fields=key&limit=1`, signal)) as {
        docs?: { key?: string }[]
      }
      workId = body.docs?.[0]?.key?.split('/').pop() ?? null
    }
    if (!workId) return null
    return fromOpenLibrary((await json(`${OPEN_LIBRARY}/works/${workId}/ratings.json`, signal)) as OpenLibraryRatings)
  }

  async function hardcover(token: string, isbn: string, signal?: AbortSignal): Promise<CommunityRating | null> {
    const body = (await json(HARDCOVER, signal, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ query: HARDCOVER_QUERY, variables: { isbn } }),
    })) as HardcoverResponse & { errors?: unknown }
    // GraphQL reports failures (expired token, missing scope) with a 200 and an errors list.
    if (body.errors) throw new Error('Hardcover rejected the rating lookup')
    return fromHardcover(body)
  }

  return {
    async lookup(book: BookInfo, signal?: AbortSignal): Promise<CommunityRating | null> {
      const token = book.isbn && options.hardcover ? await options.hardcover.accessToken().catch(() => null) : null
      const key = token ? `${book.id}|hardcover` : book.id
      if (cache.has(key)) return cache.get(key) ?? null
      const lookups = [google(book, signal), openLibrary(book, signal)]
      if (token && book.isbn) lookups.push(hardcover(token, book.isbn, signal))
      const settled = await Promise.allSettled(lookups)
      if (signal?.aborted) throw Object.assign(new Error('Rating lookup aborted'), { name: 'AbortError' })
      const rating = pickRating(settled.map((r) => (r.status === 'fulfilled' ? r.value : null)))
      // Only cache when every source answered: a failed one (quota, offline, expired token) gets another chance later.
      if (settled.every((r) => r.status === 'fulfilled')) cache.set(key, rating)
      return rating
    },
  }
}
