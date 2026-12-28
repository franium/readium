import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { BookInfo } from '../library/book.ts'
import { createRatingClient, isSameWork, fromGoogle, fromHardcover, fromHardcoverSearch, fromOpenLibrary, normalizeTitle, pickRating, ratingLine, shortRating, type RatingStore, type StoredRating } from './community-rating.ts'

const book = (id: string, isbn: string | null = null): BookInfo => ({
  id,
  title: 'Dune',
  authors: ['Frank Herbert'],
  coverUrl: null,
  publishedYear: 1965,
  pageCount: null,
  description: null,
  isbn,
})

function fakeFetch(routes: Record<string, unknown>) {
  const calls: string[] = []
  const fetchFn = async (url: string) => {
    calls.push(url)
    const match = Object.keys(routes).find((prefix) => url.startsWith(prefix))
    if (!match) return { ok: false, json: async () => null }
    return { ok: true, json: async () => routes[match] }
  }
  return { fetchFn, calls }
}

describe('parsers', () => {
  it('reads Google Books and Open Library ratings', () => {
    assert.deepEqual(fromGoogle({ volumeInfo: { averageRating: 4, ratingsCount: 12 } }), { average: 4, count: 12, source: 'Google Books' })
    assert.deepEqual(fromOpenLibrary({ summary: { average: 4.18, count: 1067 } }), { average: 4.18, count: 1067, source: 'Open Library' })
  })

  it('ignores missing ratings and too few votes', () => {
    assert.equal(fromGoogle({ volumeInfo: {} }), null)
    assert.equal(fromGoogle({ volumeInfo: { averageRating: 5, ratingsCount: 2 } }), null)
    assert.equal(fromOpenLibrary({ summary: { average: null, count: 0 } }), null)
  })
})

describe('pickRating', () => {
  it('keeps the source with more votes', () => {
    const google = { average: 5, count: 4, source: 'Google Books' as const }
    const openLibrary = { average: 4.1, count: 900, source: 'Open Library' as const }
    assert.equal(pickRating([google, openLibrary]), openLibrary)
    assert.equal(pickRating([null, null]), null)
  })
})

describe('ratingLine', () => {
  it('formats in Spanish', () => {
    assert.equal(ratingLine({ average: 4.18, count: 1067, source: 'Open Library' }), '4,2 · 1.067 valoraciones en Open Library')
  })
})

describe('shortRating', () => {
  it('gives the average with its votes', () => {
    assert.equal(shortRating({ average: 4.31, count: 7202, source: 'Hardcover' }), '4,3 (7.202)')
    assert.equal(shortRating({ average: 4, count: 12, source: 'Google Books' }), '4,0 (12)')
  })
})

describe('createRatingClient', () => {
  it('looks up Google by volume id and Open Library by ISBN', async () => {
    const { fetchFn, calls } = fakeFetch({
      'https://www.googleapis.com/books/v1/volumes/abc': { volumeInfo: { averageRating: 4.5, ratingsCount: 10 } },
      'https://openlibrary.org/search.json': { docs: [{ key: '/works/OL1W' }] },
      'https://openlibrary.org/works/OL1W/ratings.json': { summary: { average: 4.2, count: 300 } },
    })
    const rating = await createRatingClient(fetchFn).lookup(book('abc', '9780441013593'))
    assert.deepEqual(rating, { average: 4.2, count: 300, source: 'Open Library' })
    assert.equal(calls.length, 3)
  })

  it('uses the work id of Open Library results directly', async () => {
    const { fetchFn, calls } = fakeFetch({
      'https://openlibrary.org/works/OL9W/ratings.json': { summary: { average: 3.9, count: 50 } },
    })
    const rating = await createRatingClient(fetchFn).lookup(book('ol:OL9W'))
    assert.equal(rating?.count, 50)
    assert.deepEqual(calls, ['https://openlibrary.org/works/OL9W/ratings.json'])
  })

  it('does not ask Google for the id of a book imported or added by hand', async () => {
    const { fetchFn, calls } = fakeFetch({})
    assert.equal(await createRatingClient(fetchFn).lookup(book('own:1')), null)
    // Without an ISBN, only Open Library is asked, by title and author.
    assert.deepEqual(calls.map((url) => url.split('?')[0]), ['https://openlibrary.org/search.json'])
  })

  it('caches answers but retries when a source failed', async () => {
    const { fetchFn, calls } = fakeFetch({
      'https://openlibrary.org/works/OL9W/ratings.json': { summary: { average: 3.9, count: 50 } },
    })
    const client = createRatingClient(fetchFn)
    await client.lookup(book('ol:OL9W'))
    await client.lookup(book('ol:OL9W'))
    assert.equal(calls.length, 1)

    const failing = fakeFetch({})
    const retrying = createRatingClient(failing.fetchFn)
    assert.equal(await retrying.lookup(book('abc')), null)
    await retrying.lookup(book('abc'))
    // Google by its id and Open Library by title, twice.
    assert.equal(failing.calls.length, 4)
  })
})

describe('Hardcover', () => {
  const HARDCOVER = 'https://api.hardcover.app/v1/graphql'
  const hardcoverBody = (rating: number | null, count: number) => ({ data: { editions: [{ book: { rating, ratings_count: count } }] } })

  function recordingFetch(routes: Record<string, unknown>) {
    const calls: { url: string; init?: { method?: string; headers?: Record<string, string>; body?: string } }[] = []
    const fetchFn = async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
      calls.push({ url, init })
      const match = Object.keys(routes).find((prefix) => url.startsWith(prefix))
      if (!match) return { ok: false, json: async () => null }
      return { ok: true, json: async () => routes[match] }
    }
    return { fetchFn, calls }
  }

  it('reads a Hardcover book rating', () => {
    assert.deepEqual(fromHardcover(hardcoverBody(4.31, 2210)), { average: 4.31, count: 2210, source: 'Hardcover' })
    assert.equal(fromHardcover(hardcoverBody(5, 2)), null)
    assert.equal(fromHardcover(hardcoverBody(null, 0)), null)
    assert.equal(fromHardcover({ data: { editions: [] } }), null)
  })

  it('asks Hardcover by ISBN with the bearer token and wins with more votes', async () => {
    const { fetchFn, calls } = recordingFetch({
      'https://www.googleapis.com/books/v1/volumes/abc': { volumeInfo: { averageRating: 4.5, ratingsCount: 10 } },
      'https://openlibrary.org/search.json': { docs: [] },
      [HARDCOVER]: hardcoverBody(4.31, 2210),
    })
    const client = createRatingClient(fetchFn, { hardcover: { accessToken: async () => 'hc_at_token' } })
    const rating = await client.lookup(book('abc', '9780441013593'))
    assert.deepEqual(rating, { average: 4.31, count: 2210, source: 'Hardcover' })
    const call = calls.find((c) => c.url === HARDCOVER)
    assert.equal(call?.init?.method, 'POST')
    assert.equal(call?.init?.headers?.authorization, 'Bearer hc_at_token')
    assert.deepEqual(JSON.parse(call?.init?.body ?? '{}').variables, { isbn: '9780441013593' })
  })

  it('stays out when not connected', async () => {
    const notConnected = recordingFetch({ 'https://openlibrary.org/works/OL9W/ratings.json': { summary: { average: 3.9, count: 50 } } })
    await createRatingClient(notConnected.fetchFn, { hardcover: { accessToken: async () => null } }).lookup(book('abc', '9780441013593'))
    assert.ok(notConnected.calls.every((c) => c.url !== HARDCOVER))
  })

  const hit = (title: string, count: number, extra: { alternative_titles?: string[]; author_names?: string[] } = {}) => ({
    document: { title, rating: 4.4, ratings_count: count, author_names: ['Pierce Brown'], ...extra },
  })
  const searchBody = (...hits: ReturnType<typeof hit>[]) => ({ data: { search: { results: { hits } } } })
  const spanish: BookInfo = { ...book('es1', '9788427208063'), title: 'Amanecer rojo (Amanecer rojo 1)', authors: ['Pierce Brown'] }

  it('normalizes titles', () => {
    assert.equal(normalizeTitle('Amanecer rojo (Amanecer rojo 1)'), 'amanecer rojo')
    assert.equal(normalizeTitle('Dune: Edición ilustrada'), 'dune')
    assert.equal(normalizeTitle('El Señor de los Anillos'), 'el senor de los anillos')
  })

  it('matches a search hit by alternative title and author, never another book of the author', () => {
    const body = searchBody(
      hit('Golden Son', 9000, { alternative_titles: ['Hijo dorado'] }),
      hit('Red Rising', 12000, { alternative_titles: ['Amanecer rojo', 'Red Rising'] }),
      hit('Amanecer rojo', 4, { author_names: ['Otra Autora'] }),
    )
    assert.deepEqual(fromHardcoverSearch(body, spanish), { average: 4.4, count: 12000, source: 'Hardcover' })
    assert.equal(fromHardcoverSearch(searchBody(hit('Golden Son', 9000)), spanish), null)
    assert.equal(fromHardcoverSearch({ data: { search: { results: null } } }, spanish), null)
  })

  it('searches by title and author when the edition has too few votes', async () => {
    const calls: string[] = []
    const fetchFn = async (url: string, init?: { body?: string }) => {
      if (url !== HARDCOVER) return { ok: true, json: async () => ({}) }
      const { query, variables } = JSON.parse(init?.body ?? '{}')
      calls.push(variables.isbn ?? variables.query)
      return { ok: true, json: async () => (query.includes('search(') ? searchBody(hit('Red Rising', 12000, { alternative_titles: ['Amanecer rojo'] })) : hardcoverBody(4, 1)) }
    }
    const client = createRatingClient(fetchFn, { hardcover: { accessToken: async () => 'hc_at_token' } })
    assert.deepEqual(await client.lookup(spanish), { average: 4.4, count: 12000, source: 'Hardcover' })
    assert.deepEqual(calls, ['9788427208063', 'amanecer rojo Pierce Brown'])
  })

  it('searches without ISBN and skips the search when the edition already has votes', async () => {
    const noIsbn = recordingFetch({ [HARDCOVER]: searchBody(hit('Red Rising', 12000, { alternative_titles: ['Amanecer rojo'] })) })
    const rating = await createRatingClient(noIsbn.fetchFn, { hardcover: { accessToken: async () => 'hc_at_token' } }).lookup({ ...spanish, isbn: null })
    assert.equal(rating?.count, 12000)

    const withVotes = recordingFetch({ [HARDCOVER]: hardcoverBody(4.31, 2210) })
    await createRatingClient(withVotes.fetchFn, { hardcover: { accessToken: async () => 'hc_at_token' } }).lookup(book('abc', '9780441013593'))
    assert.equal(withVotes.calls.filter((c) => c.url === HARDCOVER).length, 1)
  })

  it('keeps the other sources when Hardcover fails, and asks again later', async () => {
    const { fetchFn, calls } = recordingFetch({
      'https://openlibrary.org/works/OL9W/ratings.json': { summary: { average: 3.9, count: 50 } },
      [HARDCOVER]: { errors: [{ message: 'invalid_token' }] },
    })
    const client = createRatingClient(fetchFn, { hardcover: { accessToken: async () => 'hc_at_token' } })
    const withIsbn = { ...book('ol:OL9W'), isbn: '9780441013593' }
    assert.equal((await client.lookup(withIsbn))?.source, 'Open Library')
    await client.lookup(withIsbn)
    assert.equal(calls.filter((c) => c.url === HARDCOVER).length, 2)
  })

  it('looks again once the user connects Hardcover', async () => {
    let token: string | null = null
    const { fetchFn, calls } = recordingFetch({
      'https://openlibrary.org/works/OL9W/ratings.json': { summary: { average: 3.9, count: 50 } },
      [HARDCOVER]: hardcoverBody(4.1, 800),
    })
    const client = createRatingClient(fetchFn, { hardcover: { accessToken: async () => token } })
    const withIsbn = { ...book('ol:OL9W'), isbn: '9780441013593' }
    assert.equal((await client.lookup(withIsbn))?.source, 'Open Library')
    token = 'hc_at_token'
    assert.equal((await client.lookup(withIsbn))?.source, 'Hardcover')
    assert.equal(calls.filter((c) => c.url === HARDCOVER).length, 1)
  })
})

describe('translations', () => {
  const HC = 'https://api.hardcover.app/v1/graphql'
  const OL = 'https://openlibrary.org'
  const spanish: BookInfo = { id: 'g1', title: 'El invencible', authors: ['Stanisław Lem'], coverUrl: null, publishedYear: 2021, pageCount: null, description: null, isbn: null }
  const hit = (title: string, count: number) => ({ document: { title, author_names: ['Stanisław Lem'], rating: 4.1, ratings_count: count } })
  function client() {
    const calls: { url: string; query?: string }[] = []
    const fetchFn = async (url: string, init?: { body?: string }) => {
      const query = init?.body ? (JSON.parse(init.body) as { variables: { query?: string } }).variables.query : undefined
      calls.push({ url, query })
      const ok = (body: unknown) => ({ ok: true, json: async () => body })
      if (url.startsWith(HC)) return ok({ data: { search: { results: { hits: query?.includes('invincible') ? [hit('The Invincible', 800)] : [] } } } })
      if (url.startsWith(`${OL}/search.json?title=`)) {
        return ok({ docs: [
          { key: '/works/OL2W', title: 'Solaris', author_name: ['Stanisław Lem'], editions: { docs: [{ title: 'Solaris' }] } },
          { key: '/works/OL1W', title: 'The Invincible', author_name: ['Stanisław Lem'], editions: { docs: [{ title: 'El invencible' }] } },
        ] })
      }
      if (url.startsWith(`${OL}/works/OL1W/ratings.json`)) return ok({ summary: { average: 4, count: 2 } })
      if (url.startsWith('https://www.googleapis.com')) return ok({ volumeInfo: {} })
      return { ok: false, json: async () => null }
    }
    return { calls, rating: createRatingClient(fetchFn, { hardcover: { accessToken: async () => 'token' } }) }
  }
  it('finds the work by title and author, and asks Hardcover by its original title', async () => {
    const { calls, rating } = client()
    assert.deepEqual(await rating.lookup(spanish), { average: 4.1, count: 800, source: 'Hardcover' })
    assert.deepEqual(calls.filter((c) => c.url.startsWith(HC)).map((c) => c.query), ['el invencible Stanisław Lem', 'the invincible Stanisław Lem'])
    assert.ok(calls.some((c) => c.url.startsWith(`${OL}/works/OL1W/ratings.json`)))
  })
  it('asks for the title of a work known only by its id', async () => {
    const { calls, rating } = client()
    await rating.lookup({ ...spanish, id: 'ol:OL1W' }).catch(() => null)
    assert.ok(calls.some((c) => c.url === `${OL}/works/OL1W.json`))
  })
})

describe('ratings for a list of results', () => {
  const HARDCOVER = 'https://api.hardcover.app/v1/graphql'
  const edition = (isbn_13: string, rating: number | null, ratings_count: number) => ({ isbn_13, book: { rating, ratings_count } })
  const list = [book('a', '9780441013593'), book('b', '9788427208063'), book('c')]

  function setup(editions: unknown[], token: string | null = 'hc_at_token') {
    const bodies: { variables: { isbns: string[] } }[] = []
    const fetchFn = async (url: string, init?: { body?: string }) => {
      assert.equal(url, HARDCOVER)
      bodies.push(JSON.parse(init?.body ?? '{}'))
      return { ok: true, json: async () => ({ data: { editions } }) }
    }
    return { bodies, client: createRatingClient(fetchFn, { hardcover: { accessToken: async () => token } }) }
  }

  it('asks Hardcover for every ISBN at once and keeps the answers', async () => {
    const { bodies, client } = setup([edition('9780441013593', 4.3, 10), edition('9780441013593', 4.4, 900), edition('9788427208063', 4, 1)])
    const ratings = await client.lookupList(list)
    assert.deepEqual([...ratings], [['a', { average: 4.4, count: 900, source: 'Hardcover' }]])
    assert.deepEqual(bodies.map((b) => b.variables.isbns), [['9780441013593', '9788427208063']])
    assert.deepEqual([...(await client.lookupList(list))], [...ratings])
    assert.equal(bodies.length, 1)
  })

  it('asks nothing when Hardcover is not connected or no result has an ISBN', async () => {
    const out = setup([], null)
    assert.equal((await out.client.lookupList(list)).size, 0)
    const noIsbn = setup([])
    assert.equal((await noIsbn.client.lookupList([book('c')])).size, 0)
    assert.equal(out.bodies.length + noIsbn.bodies.length, 0)
  })
})

describe('ratings the list could not find by ISBN', () => {
  const HARDCOVER = 'https://api.hardcover.app/v1/graphql'
  const king = (id: string, title: string, isbn: string | null = null): BookInfo => ({ ...book(id, isbn), title, authors: ['Stephen King'] })
  const store = king('a', 'La tienda', '9788497595896')
  const hit = (title: string, alternative_titles: string[] = []) => ({
    document: { title, alternative_titles, author_names: ['Stephen King'], rating: 3.9, ratings_count: 700 },
  })
  const found = { average: 3.9, count: 700, source: 'Hardcover' as const }

  function setup({ token = 'hc_at_token' as string | null, hits = [hit('Needful Things', ['La tienda'])], failing = false } = {}) {
    const asked: string[] = []
    const state = { failing, now: 0 }
    const fetchFn = async (url: string, init?: { body?: string }) => {
      if (url !== HARDCOVER) {
        asked.push(url.split('?')[0] ?? '')
        return { ok: false, json: async () => null }
      }
      const { query, variables } = JSON.parse(init?.body ?? '{}')
      asked.push(variables.query ?? variables.isbn ?? 'list')
      if (state.failing) return { ok: false, json: async () => null }
      return { ok: true, json: async () => ({ data: query.includes('search(') ? { search: { results: { hits } } } : { editions: [] } }) }
    }
    const client = createRatingClient(fetchFn, { hardcover: { accessToken: async () => token }, now: () => state.now })
    const run = async (books: BookInfo[], signal?: AbortSignal) => {
      const ratings: [string, unknown][] = []
      await client.lookupMissing(books, (id, rating) => ratings.push([id, rating]), signal)
      return ratings
    }
    return { asked, state, client, run }
  }

  it('searches by title and author, without repeating the ISBN, and only once', async () => {
    const { asked, client, run } = setup()
    assert.equal((await client.lookupList([store])).size, 0)
    assert.deepEqual(await run([store]), [['a', found]])
    assert.deepEqual(await run([store]), [['a', found]])
    assert.deepEqual(asked, ['list', 'la tienda Stephen King'])
  })

  it('reuses what the detail screen found', async () => {
    const { asked, client, run } = setup()
    assert.deepEqual(await client.lookup(store), found)
    const before = asked.length
    assert.deepEqual(await run([store]), [['a', found]])
    assert.equal(asked.length, before)
  })

  it('stops at the first Hardcover failure and waits a minute before asking again', async () => {
    const { asked, state, run } = setup({ failing: true })
    const books = [king('a', 'La tienda'), king('b', 'La tienda')]
    assert.deepEqual(await run(books), [])
    await run(books)
    assert.equal(asked.length, 1)
    state.failing = false
    state.now = 60_000
    assert.equal((await run(books)).length, 2)
  })

  it('goes on with the next book when only Open Library fails', async () => {
    const { run } = setup()
    assert.deepEqual(await run([king('x', 'Desconocido'), king('a', 'La tienda')]), [['a', found]])
  })

  it('asks nothing when Hardcover is not connected or the list is gone', async () => {
    const out = setup({ token: null })
    assert.deepEqual(await out.run([store]), [])
    const gone = setup()
    assert.deepEqual(await gone.run([store], AbortSignal.abort()), [])
    assert.equal(out.asked.length + gone.asked.length, 0)
  })
})

describe('ratings kept between sessions', () => {
  const DAY = 86_400_000
  const HC = 'https://api.hardcover.app/v1/graphql'
  const OL = 'https://openlibrary.org/works/OL9W/ratings.json'
  const GOOGLE = 'https://www.googleapis.com'
  const openLibrary = { average: 3.9, count: 50, source: 'Open Library' as const }
  const old = { average: 3.5, count: 40, source: 'Open Library' as const }
  const saved = { ...book('ol:OL9W'), isbn: '9780441013593' }
  const KEY = 'ol:OL9W|9780441013593'

  function memoryStore(entries: Record<string, StoredRating> = {}) {
    const kept = new Map(Object.entries(entries))
    const store: RatingStore = { read: async (key) => kept.get(key) ?? null, write: async (key, stored) => void kept.set(key, stored) }
    return { kept, store }
  }
  const noGoogle = { [GOOGLE]: { items: [] } }

  it('asks only Google in the next session, and shows what was kept at once', async () => {
    const { store } = memoryStore()
    const answers = { ...noGoogle, [OL]: { summary: { average: 3.9, count: 50 } } }
    await createRatingClient(fakeFetch(answers).fetchFn, { store, now: () => 0 }).lookup(saved)

    const next = fakeFetch(answers)
    const shown: unknown[] = []
    const rating = await createRatingClient(next.fetchFn, { store, now: () => 29 * DAY }).lookup(saved, undefined, (r) => shown.push(r))
    assert.deepEqual(rating, openLibrary)
    assert.deepEqual(shown, [openLibrary])
    assert.equal(next.calls.length, 1)
    assert.ok(next.calls[0]?.startsWith(GOOGLE))
  })

  it('never keeps what Google said', async () => {
    const { store, kept } = memoryStore()
    const google = { [GOOGLE]: { items: [{ volumeInfo: { averageRating: 4.5, ratingsCount: 900 } }] } }
    const rating = await createRatingClient(fakeFetch({ ...google, [OL]: { summary: { average: 3.9, count: 50 } } }).fetchFn, { store, now: () => 0 }).lookup(saved)
    assert.equal(rating?.source, 'Google Books')
    assert.deepEqual(kept.get(KEY), { rating: openLibrary, at: 0 })
  })

  it('asks again after a month, or after a week when there was none', async () => {
    const answers = { ...noGoogle, [OL]: { summary: { average: 3.9, count: 50 } } }
    for (const [rating, days, asked] of [[old, 29, false], [old, 30, true], [null, 6, false], [null, 7, true]] as const) {
      const { store, kept } = memoryStore({ [KEY]: { rating, at: 0 } })
      const { fetchFn, calls } = fakeFetch(answers)
      await createRatingClient(fetchFn, { store, now: () => days * DAY }).lookup(saved)
      assert.equal(calls.includes(OL), asked, `${rating ? 'rated' : 'unrated'}, ${days} days`)
      assert.deepEqual(kept.get(KEY), asked ? { rating: openLibrary, at: days * DAY } : { rating, at: 0 })
    }
  })

  it('stays with the old rating offline, without renewing it', async () => {
    const { store, kept } = memoryStore({ [KEY]: { rating: old, at: 0 } })
    assert.deepEqual(await createRatingClient(fakeFetch({}).fetchFn, { store, now: () => 90 * DAY }).lookup(saved), old)
    assert.deepEqual(kept.get(KEY), { rating: old, at: 0 })
  })

  it('finds what Hardcover said when its session cannot be renewed, and not once disconnected', async () => {
    const hardcover = { average: 4.3, count: 800, source: 'Hardcover' as const }
    const { store } = memoryStore({ 'ol:OL9W|hardcover|9780441013593': { rating: hardcover, at: 0 } })
    const { fetchFn, calls } = fakeFetch({})
    const offline = createRatingClient(fetchFn, { store, now: () => DAY, hardcover: { accessToken: () => Promise.reject(new Error('offline')) } })
    assert.deepEqual(await offline.lookup(saved), hardcover)
    const signedOut = createRatingClient(fetchFn, { store, now: () => DAY, hardcover: { accessToken: async () => null } })
    assert.equal(await signedOut.lookup(saved), null)
    assert.ok(!calls.includes(HC))
  })

  it('works without the store when it fails', async () => {
    const broken: RatingStore = { read: () => Promise.reject(new Error('disk')), write: () => Promise.reject(new Error('disk')) }
    const { fetchFn } = fakeFetch({ ...noGoogle, [OL]: { summary: { average: 3.9, count: 50 } } })
    assert.deepEqual(await createRatingClient(fetchFn, { store: broken }).lookup(saved), openLibrary)
  })
})

describe('ratings of the whole library', () => {
  const DAY = 86_400_000
  const HC = 'https://api.hardcover.app/v1/graphql'
  const dune = book('g1', '9780441013593')
  const work = book('ol:OL9W')
  const unknown = book('gr:3', '9780000000002')
  const byHand = book('own:4')

  function setup({ hardcover = true, entries = {} as Record<string, StoredRating>, fail = false } = {}) {
    const kept = new Map(Object.entries(entries))
    const store: RatingStore = { read: async (key) => kept.get(key) ?? null, write: async (key, stored) => void kept.set(key, stored) }
    const calls: string[] = []
    const fetchFn = async (url: string) => {
      calls.push(url)
      if (fail) return { ok: false, json: async () => null }
      const body = url === HC
        ? { data: { editions: [{ isbn_13: '9780441013593', book: { rating: 4.3, ratings_count: 800 } }] } }
        : { docs: [
            { key: '/works/OL2W', isbn: ['9780441013593'] },
            { key: '/works/OL1W', isbn: ['0441013597', '9780441013593'], ratings_average: 4.1, ratings_count: 300 },
            { key: '/works/OL9W', ratings_average: 3.9, ratings_count: 50 },
          ] }
      return { ok: true, json: async () => body }
    }
    const make = (now: number) => createRatingClient(fetchFn, { store, now: () => now, hardcover: { accessToken: async () => (hardcover ? 'token' : null) } })
    return { kept, calls, make }
  }

  it('asks each source once for all of them, and keeps the one with more votes', async () => {
    const { kept, calls, make } = setup()
    await make(0).prefetch([dune, work, unknown, byHand])
    assert.equal(calls.length, 2)
    const q = new URL(calls.find((url) => url !== HC) ?? '').searchParams.get('q')
    assert.equal(q, 'isbn:9780441013593 OR key:"/works/OL9W" OR isbn:9780000000002')
    assert.deepEqual(Object.fromEntries(kept), {
      'g1|hardcover|9780441013593': { rating: { average: 4.3, count: 800, source: 'Hardcover' }, at: 0, partial: true },
      'ol:OL9W|hardcover|': { rating: { average: 3.9, count: 50, source: 'Open Library' }, at: 0, partial: true },
      'gr:3|hardcover|9780000000002': { rating: null, at: 0, partial: true },
    })
  })

  it('asks Hardcover for nothing when it is not connected', async () => {
    const { kept, calls, make } = setup({ hardcover: false })
    await make(0).prefetch([dune])
    assert.ok(!calls.includes(HC))
    assert.equal(kept.get('g1|9780441013593')?.rating?.source, 'Open Library')
  })

  it('does not ask again until they are old', async () => {
    const { calls, make } = setup()
    await make(0).prefetch([dune, unknown])
    await make(6 * DAY).prefetch([dune, unknown])
    assert.equal(calls.length, 2)
    await make(8 * DAY).prefetch([dune, unknown])
    assert.equal(calls.length, 4)
    assert.equal(new URL(calls.filter((url) => url !== HC)[1] ?? '').searchParams.get('q'), 'isbn:9780000000002')
  })

  it('goes in requests of 50, and stops when the app leaves or a source fails', async () => {
    const many = Array.from({ length: 120 }, (_, i) => book(`ol:OL${i}W`))
    const all = setup({ hardcover: false })
    await all.make(0).prefetch(many)
    assert.equal(all.calls.length, 3)

    const left = setup({ hardcover: false })
    await left.make(0).prefetch(many, () => left.calls.length === 0)
    assert.equal(left.calls.length, 1)

    const old = { rating: { average: 3, count: 9, source: 'Open Library' as const }, at: -90 * DAY }
    const failing = setup({ hardcover: false, fail: true, entries: { 'ol:OL0W|': old } })
    await assert.rejects(failing.make(0).prefetch(many))
    assert.equal(failing.calls.length, 1)
    assert.deepEqual(failing.kept.get('ol:OL0W|'), old)
  })

  it('shows at once on the page, which still asks every source', async () => {
    const { calls, make } = setup({ hardcover: false })
    await make(0).prefetch([dune])
    calls.length = 0
    const shown: unknown[] = []
    await make(DAY).lookup(dune, undefined, (rating) => shown.push(rating))
    assert.deepEqual(shown, [{ average: 4.1, count: 300, source: 'Open Library' }])
    assert.ok(calls.some((url) => url.startsWith('https://openlibrary.org')))
  })
})

describe('the page of a book and the results that led to it', () => {
  const listed = { average: 4.2, count: 800, source: 'Hardcover' as const }
  const googles = { average: 4, count: 30, source: 'Google Books' as const }
  const OL = 'https://openlibrary.org/works/OL9W/ratings.json'
  function memory(first?: StoredRating) {
    const kept = new Map<string, StoredRating>(first ? [['ol:OL9W|', first]] : [])
    const store: RatingStore = { read: async (key) => kept.get(key) ?? null, write: async (key, value) => void kept.set(key, value) }
    return { kept, store }
  }

  it('shows the listed rating when its own lookup fails or finds none', async () => {
    assert.deepEqual(await createRatingClient(fakeFetch({}).fetchFn).lookup(book('abc'), undefined, undefined, googles), googles)
    const none = createRatingClient(fakeFetch({ [OL]: {} }).fetchFn)
    assert.deepEqual(await none.lookup(book('ol:OL9W'), undefined, undefined, googles), googles)
  })

  it('takes it over a recent "no rating", in this session and the next', async () => {
    const { store } = memory({ rating: null, at: 0 })
    const client = () => createRatingClient(fakeFetch({ [OL]: {} }).fetchFn, { store, now: () => 1 })
    const first = client()
    assert.equal(await first.lookup(book('ol:OL9W')), null)
    assert.deepEqual(await first.lookup(book('ol:OL9W'), undefined, undefined, listed), listed)
    assert.deepEqual(await client().lookup(book('ol:OL9W'), undefined, undefined, listed), listed)
    assert.deepEqual(await client().lookup(book('ol:OL9W')), listed)
  })

  it("never keeps Google's", async () => {
    const { kept, store } = memory()
    await createRatingClient(fakeFetch({ [OL]: {} }).fetchFn, { store, now: () => 1 }).lookup(book('ol:OL9W'), undefined, undefined, googles)
    assert.equal(kept.get('ol:OL9W|')?.rating, null)
  })

  it('does not lose an old rating because the sources find none now', async () => {
    const { store } = memory({ rating: listed, at: 0 })
    const later = createRatingClient(fakeFetch({ [OL]: {} }).fetchFn, { store, now: () => 90 * 86_400_000 })
    assert.deepEqual(await later.lookup(book('ol:OL9W')), listed)
  })

  it('knows a book in another edition, with its author written another way', () => {
    const saved = { title: 'El invencible', authors: ['Stanisław Lem'] }
    assert.ok(isSameWork(saved, { title: 'El Invencible (Impedimenta)', authors: ['Stanislaw Lem'] }))
    assert.ok(!isSameWork(saved, { title: 'Solaris', authors: ['Stanislaw Lem'] }))
    assert.ok(!isSameWork(saved, { title: 'El invencible', authors: ['Otra Autora'] }))
  })
})
