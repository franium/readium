import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { BookInfo } from '../library/book.ts'
import { createRatingClient, fromGoogle, fromOpenLibrary, pickRating, ratingLine } from './community-rating.ts'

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
    assert.equal(failing.calls.length, 2)
  })
})
