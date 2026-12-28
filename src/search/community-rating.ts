import { plainLetters, type BookInfo } from '../library/book.ts'
import { withTimeout } from './timeout.ts'

/** Average rating other readers gave a book, and where it comes from. */
export type CommunityRating = { average: number; count: number; source: 'Open Library' | 'Google Books' | 'Hardcover' }

/** Fewer votes than this say nothing about a book, so they are not shown. */
export const MIN_VOTES = 3

type FetchInit = { signal?: AbortSignal; method?: string; headers?: Record<string, string>; body?: string }
type FetchLike = (url: string, init?: FetchInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>

/** Gives the signed-in user's Hardcover access token, or null when Hardcover is not connected. */
export type HardcoverTokens = { accessToken: () => Promise<string | null> }

/**
 * What Open Library and Hardcover said of a book, and when. Google's terms do not let its answers be kept.
 * `partial`: asked for along with the rest of the library, which finds less than the book's own page.
 */
export type StoredRating = { rating: CommunityRating | null; at: number; partial?: true }

/** Keeps ratings between sessions. A failure only means asking again. */
export type RatingStore = {
  read: (key: string) => Promise<StoredRating | null>
  write: (key: string, stored: StoredRating) => Promise<void>
}

const DAY_MS = 86_400_000
/** Averages move slowly; a book without one may get its first votes sooner. */
const RATED_FRESH_MS = 30 * DAY_MS
const UNRATED_FRESH_MS = 7 * DAY_MS
/** Books of the library asked for in each request. */
const LIBRARY_CHUNK = 50

const GOOGLE = 'https://www.googleapis.com/books/v1/volumes'
const OPEN_LIBRARY = 'https://openlibrary.org'
const GOOGLE_FIELDS = 'averageRating,ratingsCount'
/** A source that has not answered by then is not going to. */
const TIMEOUT_MS = 15_000
/** After Hardcover fails (its limits, above all), a list leaves it alone for this long. */
const HARDCOVER_PAUSE_MS = 60_000
const HARDCOVER = 'https://api.hardcover.app/v1/graphql'
// One top-level field: each one costs a token of the user's Hardcover burst limit.
const HARDCOVER_QUERY = `query RatingByIsbn($isbn: String!) {
  editions(where: { _or: [{ isbn_13: { _eq: $isbn } }, { isbn_10: { _eq: $isbn } }] }, limit: 1) {
    book { rating ratings_count }
  }
}`

// Every result of a search in one field, so a list costs one token.
const HARDCOVER_LIST = `query RatingsByIsbn($isbns: [String!]!) {
  editions(where: { isbn_13: { _in: $isbns } }, limit: 100) {
    isbn_13
    book { rating ratings_count }
  }
}`

// Fallback when the edition is missing or has too few votes (translations often do): search the
// work by title and author. Hardcover indexes other-language titles as alternative_titles.
const HARDCOVER_SEARCH = `query RatingBySearch($query: String!) {
  search(query: $query, query_type: "Book", per_page: 10, page: 1) { results }
}`

const aborted = () => Object.assign(new Error('Rating lookup aborted'), { name: 'AbortError' })

class HardcoverError extends Error {
  override name = 'HardcoverError'
}

type GoogleInfo = { volumeInfo?: { averageRating?: number; ratingsCount?: number } }
type OpenLibraryRatings = { summary?: { average?: number | null; count?: number } }
type HardcoverEdition = { isbn_13?: string | null; book?: { rating?: number | null; ratings_count?: number | null } | null }
type HardcoverResponse = { data?: { editions?: HardcoverEdition[] } }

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
  return fromHardcoverEdition(body?.data?.editions?.[0])
}

function fromHardcoverEdition(edition: HardcoverEdition | undefined): CommunityRating | null {
  const book = edition?.book
  const average = book?.rating
  const count = book?.ratings_count
  if (typeof average !== 'number' || typeof count !== 'number' || count < MIN_VOTES) return null
  return { average, count, source: 'Hardcover' }
}

type HardcoverHit = {
  document?: { title?: string; alternative_titles?: string[]; author_names?: string[]; rating?: number | null; ratings_count?: number | null }
}
type HardcoverSearchResponse = { data?: { search?: { results?: { hits?: HardcoverHit[] } | null } | null } }

/** Lowercase, no accents, no subtitle or "(Saga 1)" suffix: "Amanecer rojo (Amanecer rojo 1)" → "amanecer rojo". */
export function normalizeTitle(title: string): string {
  const main = plainLetters(title)
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .split(/[:.]/)[0] ?? ''
  return main.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

/**
 * The most voted search hit that is this book: same author and the title matches its title or one of
 * its alternative titles. Anything looser would pick another book by the same author.
 */
export function fromHardcoverSearch(body: HardcoverSearchResponse | null | undefined, book: Pick<BookInfo, 'title' | 'authors'>): CommunityRating | null {
  const title = normalizeTitle(book.title)
  const authors = book.authors.map(normalizeTitle).filter(Boolean)
  if (!title || authors.length === 0) return null
  let best: CommunityRating | null = null
  for (const hit of body?.data?.search?.results?.hits ?? []) {
    const doc = hit.document
    if (!doc) continue
    const titles = [doc.title ?? '', ...(doc.alternative_titles ?? [])].map(normalizeTitle)
    const docAuthors = (doc.author_names ?? []).map(normalizeTitle)
    if (!titles.includes(title) || !docAuthors.some((a) => authors.includes(a))) continue
    const average = doc.rating
    const count = doc.ratings_count
    if (typeof average !== 'number' || typeof count !== 'number' || count < MIN_VOTES) continue
    if (!best || count > best.count) best = { average, count, source: 'Hardcover' }
  }
  return best
}

type RatedDoc = { key?: string; isbn?: string[]; ratings_average?: number; ratings_count?: number }

/** How Open Library finds a book for certain: the work it came from, or its ISBN. */
function openLibraryTerm(book: BookInfo): string | null {
  if (book.id.startsWith('ol:')) return `key:"/works/${book.id.slice(3)}"`
  return book.isbn ? `isbn:${book.isbn}` : null
}

type OpenLibraryWork = { id: string; title: string | null }
type SearchDoc = { key?: string; title?: string; author_name?: string[]; editions?: { docs?: { title?: string }[] } }
type SearchBody = { docs?: SearchDoc[] }

/** An Open Library result is the book when an author is the same and the work or the edition found has its title. */
function isSameBook(doc: SearchDoc, book: Pick<BookInfo, 'title' | 'authors'>): boolean {
  const title = normalizeTitle(book.title)
  const authors = book.authors.map(normalizeTitle)
  const titles = [doc.title, ...(doc.editions?.docs ?? []).map((edition) => edition.title)].flatMap((t) => (t ? [normalizeTitle(t)] : []))
  return titles.includes(title) && (doc.author_name ?? []).some((name) => authors.includes(normalizeTitle(name)))
}

/** The same title by the same author, whatever the edition or the catalogue. */
export function isSameWork(a: Pick<BookInfo, 'title' | 'authors'>, b: Pick<BookInfo, 'title' | 'authors'>): boolean {
  const title = normalizeTitle(a.title)
  if (!title || title !== normalizeTitle(b.title)) return false
  const authors = a.authors.map(normalizeTitle).filter(Boolean)
  return b.authors.some((name) => authors.includes(normalizeTitle(name)))
}

/** The sources rate different readers, so their averages are not mixed: the one with more votes wins. */
export function pickRating(ratings: readonly (CommunityRating | null)[]): CommunityRating | null {
  return ratings.reduce<CommunityRating | null>((best, r) => (r && (!best || r.count > best.count) ? r : best), null)
}

/** "4,2" */
export const averageText = (rating: CommunityRating) => rating.average.toFixed(1).replace('.', ',')

/** "1.067" */
const countText = (rating: CommunityRating) => String(rating.count).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** "4,2 (1.067)" */
export const shortRating = (rating: CommunityRating) => `${averageText(rating)} (${countText(rating)})`

/** "4,2 · 1.067 valoraciones en Open Library" */
export function ratingLine(rating: CommunityRating): string {
  return `${averageText(rating)} · ${countText(rating)} ${rating.count === 1 ? 'valoración' : 'valoraciones'} en ${rating.source}`
}

/**
 * Looks up a book's community rating in Google Books, Open Library and, when the user connected it, Hardcover.
 * Cached by book id and by whether Hardcover took part, so connecting Hardcover asks again. With a `store`,
 * what may be kept outlives the session.
 */
export function createRatingClient(fetchFn: FetchLike, options: { googleApiKey?: string; hardcover?: HardcoverTokens; store?: RatingStore; now?: () => number } = {}) {
  const { now = Date.now, store } = options
  const cache = new Map<string, CommunityRating | null>()
  const byIsbn = new Map<string, CommunityRating | null>()
  // Hardcover's own answers, shared by the detail screen and the lists.
  const byBook = new Map<string, CommunityRating | null>()
  const bookKey = (book: BookInfo) => `${book.id}|${book.isbn ?? ''}`
  let pausedUntil = 0

  async function json(url: string, signal?: AbortSignal, init: Omit<FetchInit, 'signal'> = {}): Promise<unknown> {
    return withTimeout(
      TIMEOUT_MS,
      async (limited) => {
        const response = await fetchFn(url, { ...init, signal: limited })
        if (!response.ok) throw new Error('Rating lookup responded with an error')
        return response.json()
      },
      signal,
    )
  }

  function withKey(url: string): string {
    return options.googleApiKey ? `${url}&key=${encodeURIComponent(options.googleApiKey)}` : url
  }

  async function google(book: BookInfo, signal?: AbortSignal): Promise<CommunityRating | null> {
    // Only Google's own ids have no prefix: "ol:", "gr:" (Goodreads) and "own:" (by hand) go by ISBN.
    if (!book.id.includes(':')) {
      const url = withKey(`${GOOGLE}/${encodeURIComponent(book.id)}?fields=volumeInfo(${GOOGLE_FIELDS})`)
      return fromGoogle((await json(url, signal)) as GoogleInfo)
    }
    if (!book.isbn) return null
    const url = withKey(`${GOOGLE}?q=isbn:${book.isbn}&maxResults=1&fields=items(volumeInfo(${GOOGLE_FIELDS}))`)
    const body = (await json(url, signal)) as { items?: GoogleInfo[] }
    return fromGoogle(body.items?.[0])
  }

  /**
   * The Open Library work of the book, with its title, which is usually the original one ("The
   * Invincible" for "El invencible"). By id, by ISBN or, failing both, by title and author.
   */
  async function openLibraryWork(book: BookInfo, signal?: AbortSignal): Promise<OpenLibraryWork | null> {
    if (book.id.startsWith('ol:')) return { id: book.id.slice(3), title: null }
    const workOf = (doc: SearchDoc | undefined) => {
      const id = doc?.key?.split('/').pop()
      return id ? { id, title: doc?.title ?? null } : null
    }
    if (book.isbn) {
      const body = (await json(`${OPEN_LIBRARY}/search.json?isbn=${book.isbn}&fields=key,title&limit=1`, signal)) as SearchBody
      const work = workOf(body.docs?.[0])
      if (work) return work
    }
    const author = book.authors[0]
    if (!author || !book.title) return null
    const params = `title=${encodeURIComponent(normalizeTitle(book.title))}&author=${encodeURIComponent(author)}`
    const body = (await json(`${OPEN_LIBRARY}/search.json?${params}&fields=key,title,author_name,editions,editions.title&limit=5`, signal)) as SearchBody
    return workOf(body.docs?.find((doc) => isSameBook(doc, book)))
  }

  /** The work's own title, asked for only when a search by the book's title found nothing. */
  async function originalTitle(work: OpenLibraryWork | null, signal?: AbortSignal): Promise<string | null> {
    if (!work) return null
    if (work.title) return work.title
    const body = (await json(`${OPEN_LIBRARY}/works/${work.id}.json`, signal)) as { title?: string }
    return body.title ?? null
  }

  async function openLibrary(work: OpenLibraryWork | null, signal?: AbortSignal): Promise<CommunityRating | null> {
    if (!work) return null
    return fromOpenLibrary((await json(`${OPEN_LIBRARY}/works/${work.id}/ratings.json`, signal)) as OpenLibraryRatings)
  }

  async function hardcoverQuery(token: string, query: string, variables: Record<string, string | string[]>, signal?: AbortSignal): Promise<unknown> {
    const body = (await json(HARDCOVER, signal, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ query, variables }),
    }).catch((cause: unknown) => {
      throw new HardcoverError('Hardcover did not answer', { cause })
    })) as { errors?: unknown }
    // GraphQL reports failures (expired token, missing scope) with a 200 and an errors list.
    if (body.errors) throw new HardcoverError('Hardcover rejected the rating lookup')
    return body
  }

  /** `work` is asked for only when the title finds nothing. Rejects, and is not remembered, when a source fails. */
  async function hardcover(token: string, book: BookInfo, work: () => Promise<OpenLibraryWork | null>, signal?: AbortSignal): Promise<CommunityRating | null> {
    const key = bookKey(book)
    const known = byBook.get(key)
    if (known !== undefined) return known
    const rating = await askHardcover(token, book, work, signal)
    byBook.set(key, rating)
    return rating
  }

  async function askHardcover(token: string, book: BookInfo, work: () => Promise<OpenLibraryWork | null>, signal?: AbortSignal): Promise<CommunityRating | null> {
    if (book.isbn) {
      // A list may have asked for this ISBN already.
      const listed = byIsbn.get(book.isbn)
      const rating =
        listed !== undefined ? listed : fromHardcover((await hardcoverQuery(token, HARDCOVER_QUERY, { isbn: book.isbn }, signal)) as HardcoverResponse)
      if (rating) return rating
    }
    const author = book.authors[0]
    if (!author || !book.title) return null
    const search = async (title: string) =>
      fromHardcoverSearch(
        (await hardcoverQuery(token, HARDCOVER_SEARCH, { query: `${normalizeTitle(title)} ${author}` }, signal)) as HardcoverSearchResponse,
        { title, authors: book.authors },
      )
    const byTitle = await search(book.title)
    if (byTitle) return byTitle
    // Translations Hardcover does not know by their title: by the original one.
    const original = await originalTitle(await work(), signal)
    return original && normalizeTitle(original) !== normalizeTitle(book.title) ? search(original) : null
  }

  // By ISBN too: another one may find what the last did not.
  const storeKeyOf = (book: BookInfo, connected: boolean) => `${book.id}${connected ? '|hardcover' : ''}|${book.isbn ?? ''}`

  const isRecent = (stored: StoredRating | null) => {
    if (!stored) return false
    const age = now() - stored.at
    return age >= 0 && age < (stored.rating ? RATED_FRESH_MS : UNRATED_FRESH_MS)
  }

  /** Hardcover's ratings by ISBN, into `byIsbn`, in a single request. */
  async function listHardcover(token: string, books: readonly BookInfo[], signal?: AbortSignal): Promise<void> {
    const isbns = [...new Set(books.flatMap((b) => (b.isbn && !byIsbn.has(b.isbn) ? [b.isbn] : [])))]
    if (isbns.length === 0) return
    const body = (await hardcoverQuery(token, HARDCOVER_LIST, { isbns }, signal)) as HardcoverResponse
    const editions = body.data?.editions ?? []
    for (const isbn of isbns) byIsbn.set(isbn, pickRating(editions.filter((e) => e.isbn_13 === isbn).map(fromHardcoverEdition)))
  }

  /** Open Library's ratings by book id, in a single request. */
  async function listOpenLibrary(books: readonly BookInfo[]): Promise<Map<string, CommunityRating>> {
    const ratings = new Map<string, CommunityRating>()
    const terms = [...new Set(books.flatMap((book) => openLibraryTerm(book) ?? []))]
    if (terms.length === 0) return ratings
    const params = new URLSearchParams({ q: terms.join(' OR '), fields: 'key,isbn,ratings_average,ratings_count', limit: String(2 * terms.length) })
    const docs = ((await json(`${OPEN_LIBRARY}/search.json?${params.toString()}`)) as { docs?: RatedDoc[] }).docs ?? []
    for (const book of books) {
      // The same ISBN may be in two works, one of them an empty duplicate.
      const found = docs.filter((d) => (book.id.startsWith('ol:') ? d.key === `/works/${book.id.slice(3)}` : book.isbn && d.isbn?.includes(book.isbn)))
      const rating = pickRating(found.map((d) => fromOpenLibrary({ summary: { average: d.ratings_average, count: d.ratings_count } })))
      if (rating) ratings.set(book.id, rating)
    }
    return ratings
  }

  return {
    /**
     * Keeps the ratings of the whole library, many books to a request, so that a page has one to show the
     * first time it opens. Only the books without a recent one are asked for, and the round ends at the
     * first failure: the rest wait for the next.
     */
    async prefetch(books: readonly BookInfo[], active: () => boolean = () => true): Promise<void> {
      if (!store) return
      const token = (await options.hardcover?.accessToken()) ?? null
      const pending: { book: BookInfo; key: string; stored: StoredRating | null }[] = []
      for (const book of books) {
        if (!book.isbn && !openLibraryTerm(book)) continue
        const key = storeKeyOf(book, token !== null)
        const stored = await store.read(key)
        if (!isRecent(stored)) pending.push({ book, key, stored })
      }
      for (let i = 0; i < pending.length && active(); i += LIBRARY_CHUNK) {
        const chunk = pending.slice(i, i + LIBRARY_CHUNK)
        const asked = chunk.map(({ book }) => book)
        const [openLibraryRatings] = await Promise.all([listOpenLibrary(asked), token ? listHardcover(token, asked) : null])
        for (const { book, key, stored } of chunk) {
          const fromList = pickRating([openLibraryRatings.get(book.id) ?? null, (token && book.isbn && byIsbn.get(book.isbn)) || null])
          await store.write(key, { rating: fromList ?? stored?.rating ?? null, at: now(), partial: true })
        }
      }
    },
    /**
     * Hardcover's ratings for a list of results, by book id, in a single request. Matches by ISBN only:
     * the search by title costs a request per book, so `lookupMissing` does it for the few on screen.
     */
    async lookupList(books: readonly BookInfo[], signal?: AbortSignal): Promise<Map<string, CommunityRating>> {
      const ratings = new Map<string, CommunityRating>()
      const token = await options.hardcover?.accessToken()
      if (!token) return ratings
      await listHardcover(token, books, signal)
      for (const { id, isbn } of books) {
        const rating = isbn ? byIsbn.get(isbn) : null
        if (rating) ratings.set(id, rating)
      }
      return ratings
    },
    /**
     * Hardcover's ratings for the books `lookupList` did not find, searched like the detail screen does.
     * One at a time, because Hardcover allows few requests in a row; its first failure ends the round.
     */
    async lookupMissing(books: readonly BookInfo[], onRating: (id: string, rating: CommunityRating) => void, signal?: AbortSignal): Promise<void> {
      const token = await options.hardcover?.accessToken()
      if (!token) return
      for (const book of books) {
        if (signal?.aborted) return
        if (now() < pausedUntil && !byBook.has(bookKey(book))) continue
        try {
          const rating = await hardcover(token, book, () => openLibraryWork(book, signal), signal)
          if (rating && !signal?.aborted) onRating(book.id, rating)
        } catch (error) {
          // Without Open Library only this book is left out; without Hardcover, all the rest.
          if (error instanceof HardcoverError && !signal?.aborted) pausedUntil = now() + HARDCOVER_PAUSE_MS
        }
      }
    },
    /** What Hardcover has already said of a book this session, on its page or in a list; it costs no request. */
    heard: (book: BookInfo): CommunityRating | null => pickRating([byBook.get(bookKey(book)) ?? null, (book.isbn && byIsbn.get(book.isbn)) || null]),
    /**
     * `onStored` gets the rating kept from another session at once, before anyone answers. `listed` is the one
     * the results of a search showed for the book: its page never knows less than they did.
     */
    async lookup(
      book: BookInfo,
      signal?: AbortSignal,
      onStored?: (rating: CommunityRating) => void,
      listed: CommunityRating | null = null,
    ): Promise<CommunityRating | null> {
      // Undefined: connected, but its session could not be renewed (offline). What it said before still counts.
      const token = options.hardcover ? await options.hardcover.accessToken().catch(() => undefined) : null
      const key = token === null ? book.id : `${book.id}|hardcover`
      if (cache.has(key)) return pickRating([cache.get(key) ?? null, listed])
      const storeKey = storeKeyOf(book, token !== null)
      const stored = (await store?.read(storeKey).catch(() => null)) ?? null
      if (signal?.aborted) throw aborted()
      const shown = pickRating([stored?.rating ?? null, listed])
      if (shown) onStored?.(shown)
      // Google's may not be kept.
      const keptListed = listed?.source === 'Google Books' ? null : listed
      const fresh = !stored?.partial && isRecent(stored)

      const keepable: Promise<CommunityRating | null>[] = []
      if (!fresh) {
        const work = openLibraryWork(book, signal)
        keepable.push(work.then((found) => openLibrary(found, signal)))
        if (token) keepable.push(hardcover(token, book, () => work, signal))
        else if (token === undefined) keepable.push(Promise.reject(new HardcoverError('No Hardcover session')))
      }
      const [[fromGoogleBooks], kept] = await Promise.all([Promise.allSettled([google(book, signal)]), Promise.allSettled(keepable)])
      if (signal?.aborted) throw aborted()
      const complete = kept.every((r) => r.status === 'fulfilled')
      const answers = kept.map((r) => (r.status === 'fulfilled' ? r.value : null))
      // An old rating gives way only once every source has answered again, and never to none: a book does not lose its votes.
      const old = stored?.rating ?? null
      const best = pickRating([...(fresh || !complete ? [...answers, old] : answers), keptListed]) ?? old
      if (complete && (!fresh || best !== old)) {
        store?.write(storeKey, { rating: best, at: now() }).catch(() => {
          // It is asked for again next time.
        })
      }
      const rating = pickRating([fromGoogleBooks.status === 'fulfilled' ? fromGoogleBooks.value : null, best, listed])
      // Only cache when every source answered: a failed one (quota, offline, expired token) gets another chance later.
      if (complete && fromGoogleBooks.status === 'fulfilled') cache.set(key, rating)
      return rating
    },
  }
}
