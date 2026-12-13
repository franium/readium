import type { BookInfo } from '../library/book.ts'

/** Average rating other readers gave a book, and where it comes from. */
export type CommunityRating = { average: number; count: number; source: 'Open Library' | 'Google Books' }

/** Fewer votes than this say nothing about a book, so they are not shown. */
export const MIN_VOTES = 3

type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>

const GOOGLE = 'https://www.googleapis.com/books/v1/volumes'
const OPEN_LIBRARY = 'https://openlibrary.org'
const GOOGLE_FIELDS = 'averageRating,ratingsCount'

type GoogleInfo = { volumeInfo?: { averageRating?: number; ratingsCount?: number } }
type OpenLibraryRatings = { summary?: { average?: number | null; count?: number } }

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

/** The two sources rate different readers, so their averages are not mixed: the one with more votes wins. */
export function pickRating(ratings: readonly (CommunityRating | null)[]): CommunityRating | null {
  return ratings.reduce<CommunityRating | null>((best, r) => (r && (!best || r.count > best.count) ? r : best), null)
}

/** "4,2 · 1.067 valoraciones en Open Library" */
export function ratingLine(rating: CommunityRating): string {
  const average = rating.average.toFixed(1).replace('.', ',')
  const count = String(rating.count).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${average} · ${count} ${rating.count === 1 ? 'valoración' : 'valoraciones'} en ${rating.source}`
}

/** Looks up a book's community rating in Google Books and Open Library, cached by book id. */
export function createRatingClient(fetchFn: FetchLike, options: { googleApiKey?: string } = {}) {
  const cache = new Map<string, CommunityRating | null>()

  async function json(url: string, signal?: AbortSignal): Promise<unknown> {
    const response = await fetchFn(url, { signal })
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

  return {
    async lookup(book: BookInfo, signal?: AbortSignal): Promise<CommunityRating | null> {
      if (cache.has(book.id)) return cache.get(book.id) ?? null
      const settled = await Promise.allSettled([google(book, signal), openLibrary(book, signal)])
      if (signal?.aborted) throw Object.assign(new Error('Rating lookup aborted'), { name: 'AbortError' })
      const rating = pickRating(settled.map((r) => (r.status === 'fulfilled' ? r.value : null)))
      // Only cache when both answered: a failed source (quota, offline) gets another chance later.
      if (settled.every((r) => r.status === 'fulfilled')) cache.set(book.id, rating)
      return rating
    },
  }
}
