import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createSearchClient } from './book-search.ts'
import { buildSearchUrl, mapVolume, normalizeQuery, parseSearchResponse } from './google-books.ts'
import { parseOpenLibraryResponse } from './open-library.ts'

const volume = {
  id: 'abc',
  volumeInfo: {
    title: 'Dune',
    subtitle: 'Edición aniversario',
    authors: ['Frank Herbert'],
    publishedDate: '1965-08-01',
    pageCount: 612,
    description: 'Arrakis.',
    imageLinks: { thumbnail: 'http://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api' },
  },
}

describe('normalizeQuery', () => {
  it('trims, lowercases and collapses whitespace', () => {
    assert.equal(normalizeQuery('  El   Señor de los ANILLOS '), 'el señor de los anillos')
  })
})

describe('buildSearchUrl', () => {
  it('returns null for queries shorter than 2 characters', () => {
    assert.equal(buildSearchUrl(' a '), null)
  })

  it('requests only the fields the app uses, 20 books at most', () => {
    const url = new URL(buildSearchUrl('dune herbert') ?? '')
    assert.equal(url.origin + url.pathname, 'https://www.googleapis.com/books/v1/volumes')
    assert.equal(url.searchParams.get('q'), 'dune herbert')
    assert.equal(url.searchParams.get('maxResults'), '20')
    assert.equal(url.searchParams.get('printType'), 'books')
    assert.match(url.searchParams.get('fields') ?? '', /^items\(id,volumeInfo\(/)
  })
})

describe('mapVolume', () => {
  it('maps a Google Books volume to BookInfo with an https cover without the page curl', () => {
    assert.deepEqual(mapVolume(volume), {
      id: 'abc',
      title: 'Dune',
      authors: ['Frank Herbert'],
      publishedYear: 1965,
      pageCount: 612,
      description: 'Arrakis.',
      coverUrl: 'https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1&source=gbs_api',
      isbn: null,
    })
  })

  it('fills missing optional data with nulls and empty authors', () => {
    assert.deepEqual(mapVolume({ id: 'x', volumeInfo: { title: 'Solo título' } }), {
      id: 'x',
      title: 'Solo título',
      authors: [],
      publishedYear: null,
      pageCount: null,
      description: null,
      coverUrl: null,
      isbn: null,
    })
  })

  it('drops volumes without id or title', () => {
    assert.equal(mapVolume({ id: 'x', volumeInfo: {} }), null)
    assert.equal(mapVolume({ volumeInfo: { title: 'No id' } }), null)
  })
})

describe('parseSearchResponse', () => {
  it('returns an empty list when there are no items', () => {
    assert.deepEqual(parseSearchResponse({ totalItems: 0 }), [])
  })

  it('removes duplicated ids', () => {
    assert.equal(parseSearchResponse({ items: [volume, volume] }).length, 1)
  })
})

describe('createSearchClient', () => {
  function fakeFetch(body: unknown, ok = true) {
    const calls: string[] = []
    const fetchFn = async (url: string) => {
      calls.push(url)
      return { ok, status: ok ? 200 : 503, json: async () => body }
    }
    return { calls, fetchFn }
  }

  it('fetches once per normalized query and serves repeats from cache', async () => {
    const { calls, fetchFn } = fakeFetch({ items: [volume] })
    const client = createSearchClient(fetchFn)
    const first = await client.search('Dune')
    const second = await client.search('  dune ')
    assert.equal(calls.length, 1)
    assert.equal(second, first)
    assert.equal(first[0]?.title, 'Dune')
  })

  it('remembers result books by id for the detail screen', async () => {
    const { fetchFn } = fakeFetch({ items: [volume] })
    const client = createSearchClient(fetchFn)
    await client.search('dune')
    assert.equal(client.remembered('abc')?.title, 'Dune')
  })

  it('throws a SearchError when every provider fails and does not cache it', async () => {
    const { calls, fetchFn } = fakeFetch({}, false)
    const client = createSearchClient(fetchFn)
    await assert.rejects(client.search('dune'), { name: 'SearchError' })
    await assert.rejects(client.search('dune'), { name: 'SearchError' })
    assert.equal(calls.length, 4)
  })

  it('returns an empty list without fetching for too-short queries', async () => {
    const { calls, fetchFn } = fakeFetch({ items: [volume] })
    const client = createSearchClient(fetchFn)
    assert.deepEqual(await client.search('d'), [])
    assert.equal(calls.length, 0)
  })
})

describe('API key', () => {
  it('adds the optional Google Books API key to the request', () => {
    const url = new URL(buildSearchUrl('dune', 'KEY123') ?? '')
    assert.equal(url.searchParams.get('key'), 'KEY123')
  })
})

describe('Open Library fallback', () => {
  const openLibraryBody = {
    docs: [
      { key: '/works/OL893414W', title: 'Dune', author_name: ['Frank Herbert'], first_publish_year: 1965, number_of_pages_median: 605, cover_i: 11481354 },
      { key: '/works/OL1W', title: 'Sin portada' },
    ],
  }

  function routedFetch(googleStatus: number) {
    const calls: string[] = []
    const fetchFn = async (url: string) => {
      calls.push(url)
      if (url.startsWith('https://www.googleapis.com')) {
        return { ok: googleStatus === 200, status: googleStatus, json: async () => ({ items: [volume] }) }
      }
      return { ok: true, status: 200, json: async () => openLibraryBody }
    }
    return { calls, fetchFn }
  }

  it('maps Open Library docs to BookInfo with medium covers', () => {
    assert.deepEqual(parseOpenLibraryResponse(openLibraryBody), [
      {
        id: 'ol:OL893414W',
        title: 'Dune',
        authors: ['Frank Herbert'],
        publishedYear: 1965,
        pageCount: 605,
        description: null,
        coverUrl: 'https://covers.openlibrary.org/b/id/11481354-M.jpg',
        isbn: null,
      },
      { id: 'ol:OL1W', title: 'Sin portada', authors: [], publishedYear: null, pageCount: null, description: null, coverUrl: null, isbn: null },
    ])
  })

  it('falls back to Open Library when Google Books is rate limited', async () => {
    const { calls, fetchFn } = routedFetch(429)
    const client = createSearchClient(fetchFn)
    const books = await client.search('dune')
    assert.equal(calls.length, 2)
    assert.match(calls[1] ?? '', /^https:\/\/openlibrary\.org\/search\.json\?/)
    assert.equal(books[0]?.id, 'ol:OL893414W')
    assert.equal(client.remembered('ol:OL893414W')?.title, 'Dune')
  })

  it('uses only Google Books when it answers', async () => {
    const { calls, fetchFn } = routedFetch(200)
    const client = createSearchClient(fetchFn)
    await client.search('dune')
    assert.equal(calls.length, 1)
  })

  it('does not fall back when the request was aborted', async () => {
    const fetchFn = async () => {
      throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    }
    const client = createSearchClient(fetchFn)
    await assert.rejects(client.search('dune'), { name: 'AbortError' })
  })
})

describe('ISBN lookups', () => {
  it('asks Open Library when Google Books has no result for an ISBN', async () => {
    const calls: string[] = []
    const fetchFn = async (url: string) => {
      calls.push(url)
      const body = url.startsWith('https://www.googleapis.com')
        ? { totalItems: 0 }
        : { docs: [{ key: '/works/OL893414W', title: 'Dune' }] }
      return { ok: true, status: 200, json: async () => body }
    }
    const books = await createSearchClient(fetchFn).search('isbn:9780441013593')
    assert.equal(calls.length, 2)
    assert.equal(books[0]?.id, 'ol:OL893414W')
  })

  it('searches a typed ISBN as an ISBN, like a scanned one', async () => {
    for (const typed of ['9780441013593', ' 978-0-441-01359-3 ', '0441013597', 'ISBN 978 0441013593']) {
      const calls: string[] = []
      const fetchFn = async (url: string) => {
        calls.push(url)
        return { ok: true, status: 200, json: async () => ({ items: [volume] }) }
      }
      const [book] = await createSearchClient(fetchFn).search(typed)
      assert.equal(new URL(calls[0] ?? '').searchParams.get('q'), 'isbn:9780441013593', typed)
      assert.equal(book?.isbn, '9780441013593', typed)
    }
  })

  it('keeps numbers that are not valid ISBNs as text', async () => {
    for (const typed of ['1984', '9780441013590', '2001 odisea']) {
      const calls: string[] = []
      const fetchFn = async (url: string) => {
        calls.push(url)
        return { ok: true, status: 200, json: async () => ({ items: [volume] }) }
      }
      await createSearchClient(fetchFn).search(typed)
      assert.equal(new URL(calls[0] ?? '').searchParams.get('q'), normalizeQuery(typed), typed)
    }
  })

  it('asks Open Library for a title Google does not have', async () => {
    const calls: string[] = []
    const fetchFn = async (url: string) => {
      calls.push(url)
      return { ok: true, status: 200, json: async () => (url.includes('openlibrary') ? { docs: [{ key: '/works/OL1W', title: 'Dune' }] } : { totalItems: 0 }) }
    }
    assert.deepEqual((await createSearchClient(fetchFn).search('dune')).map((b) => b.id), ['ol:OL1W'])
    assert.equal(calls.length, 2)
  })

  it('finds nothing when neither has it, even if Open Library fails', async () => {
    for (const ok of [true, false]) {
      const fetchFn = async (url: string) => {
        const up = ok || !url.includes('openlibrary')
        return { ok: up, status: up ? 200 : 503, json: async () => ({}) }
      }
      assert.deepEqual(await createSearchClient(fetchFn).search('zzzz'), [])
    }
  })
})

describe('ISBN on results', () => {
  it('reads the ISBN-13 from Google, converting an ISBN-10 when that is all there is', () => {
    const with13 = { id: 'a', volumeInfo: { title: 'A', industryIdentifiers: [{ type: 'ISBN_10', identifier: '0441013597' }, { type: 'ISBN_13', identifier: '9780441013593' }] } }
    const with10 = { id: 'b', volumeInfo: { title: 'B', industryIdentifiers: [{ type: 'ISBN_10', identifier: '0441013597' }] } }
    assert.equal(mapVolume(with13)?.isbn, '9780441013593')
    assert.equal(mapVolume(with10)?.isbn, '9780441013593')
  })

  it('tags results of a scanned ISBN with it when the provider does not return it', async () => {
    const fetchFn = async () => ({ ok: true, status: 200, json: async () => ({ items: [volume] }) })
    const [book] = await createSearchClient(fetchFn).search('isbn:9780441013593')
    assert.equal(book?.isbn, '9780441013593')
  })

  it('forgets the oldest remembered results past 500', async () => {
    let n = 0
    const fetchFn = async () => {
      n += 1
      const items = Array.from({ length: 20 }, (_, i) => ({ id: `${n}-${i}`, volumeInfo: { title: 'T' } }))
      return { ok: true, status: 200, json: async () => ({ items }) }
    }
    const client = createSearchClient(fetchFn)
    for (let q = 0; q < 26; q++) await client.search(`query ${q}`)
    assert.equal(client.remembered('1-0'), undefined)
    assert.equal(client.remembered('26-19')?.title, 'T')
  })
})

describe('speed', () => {
  const later = <T>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms))
  const answer = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => body })
  const googleBody = { items: [volume] }
  const olBody = { docs: [{ key: '/works/OL1W', title: 'Dune' }] }
  function client(googleMs: number, olMs: number, { googleOk = true, olOk = true } = {}) {
    const calls: string[] = []
    const aborted: string[] = []
    const fetchFn = (url: string, init?: { signal?: AbortSignal }) => {
      const source = url.startsWith('https://www.googleapis.com') ? 'google' : 'ol'
      calls.push(source)
      init?.signal?.addEventListener('abort', () => aborted.push(source))
      return source === 'google' ? later(googleMs, answer(googleBody, googleOk)) : later(olMs, answer(olBody, olOk))
    }
    return { calls, aborted, search: createSearchClient(fetchFn, { patienceMs: 20, timeoutMs: 200 }) }
  }
  it('does not ask Open Library while Google answers in time', async () => {
    const { calls, search } = client(5, 5)
    assert.equal((await search.search('dune'))[0]?.id, 'abc')
    await later(30, null)
    assert.deepEqual(calls, ['google'])
  })
  it('takes Open Library when Google keeps it waiting, and leaves Google', async () => {
    const { calls, aborted, search } = client(150, 5)
    assert.equal((await search.search('dune'))[0]?.id, 'ol:OL1W')
    assert.deepEqual([calls, aborted], [['google', 'ol'], ['google', 'ol']])
  })
  it('keeps Google when it answers first after all', async () => {
    const { search } = client(30, 100)
    assert.equal((await search.search('dune'))[0]?.id, 'abc')
  })
  it('gives up on one that never answers', async () => {
    const { search } = client(1000, 1000)
    await assert.rejects(search.search('dune'), { name: 'SearchError' })
  })
  it('falls back at once when Google fails before the wait is over', async () => {
    const { calls, search } = client(1, 1, { googleOk: false })
    assert.equal((await search.search('dune'))[0]?.id, 'ol:OL1W')
    assert.deepEqual(calls, ['google', 'ol'])
  })
  it('answers from the cache without asking', async () => {
    const { search } = client(1, 1)
    await search.search('dune')
    assert.equal(search.cached('  DUNE ')?.[0]?.id, 'abc')
    assert.equal(search.cached('emma'), undefined)
  })
})

describe('Spanish editions', () => {
  it('come first from Google, the rest keeping their order', () => {
    const v = (id: string, language: string) => ({ id, volumeInfo: { title: id, language } })
    const books = parseSearchResponse({ items: [v('a', 'en'), v('b', 'es'), v('c', 'fr'), v('d', 'es')] })
    assert.deepEqual(books.map((b) => b.id), ['b', 'd', 'a', 'c'])
  })
  it('come first from Open Library too', () => {
    const books = parseOpenLibraryResponse({
      docs: [{ key: '/works/OL1W', title: 'A', language: ['eng'] }, { key: '/works/OL2W', title: 'B', language: ['eng', 'spa'] }],
    })
    assert.deepEqual(books.map((b) => b.id), ['ol:OL2W', 'ol:OL1W'])
  })
})

describe('ratings that come with the results', () => {
  const answer = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

  it('keeps the Google rating apart from the book, which is what gets saved', async () => {
    const rated = { ...volume, volumeInfo: { ...volume.volumeInfo, averageRating: 4.5, ratingsCount: 12 } }
    const client = createSearchClient(async () => answer({ items: [rated, { id: 'few', volumeInfo: { title: 'Few', averageRating: 5, ratingsCount: 1 } }] }))
    const [first] = await client.search('dune')
    assert.deepEqual(first, mapVolume(volume))
    assert.deepEqual(client.rating('abc'), { average: 4.5, count: 12, source: 'Google Books' })
    assert.equal(client.rating('few'), null)
    assert.match(new URL(buildSearchUrl('dune') ?? '').searchParams.get('fields') ?? '', /averageRating,ratingsCount/)
  })

  it('reads the rating of Open Library results', async () => {
    const urls: string[] = []
    const client = createSearchClient(async (url) => {
      urls.push(url)
      return url.includes('googleapis') ? { ok: false, status: 429, json: async () => null } : answer({ docs: [{ key: '/works/OL1W', title: 'Dune', ratings_average: 4.1, ratings_count: 34 }] })
    })
    await client.search('dune')
    assert.deepEqual(client.rating('ol:OL1W'), { average: 4.1, count: 34, source: 'Open Library' })
    assert.match(new URL(urls[1] ?? '').searchParams.get('fields') ?? '', /ratings_average,ratings_count/)
  })
})
