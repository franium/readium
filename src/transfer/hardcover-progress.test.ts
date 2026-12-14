import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book } from '../library/book.ts'
import { fetchHardcoverReading, HardcoverScopeError, planProgressUpdates, type HardcoverReading } from './hardcover-progress.ts'

const book = (id: string, overrides: Partial<Book> = {}): Book =>
  ({
    id,
    title: id,
    authors: [],
    coverUrl: null,
    publishedYear: null,
    pageCount: 400,
    description: null,
    isbn: '9780441013593',
    shelf: 'reading',
    rating: null,
    addedAt: 0,
    updatedAt: 0,
    startedAt: 0,
    finishedAt: null,
    currentPage: 100,
    notes: null,
    pastReads: [],
    ...overrides,
  }) as Book

const reading = (page: number, overrides: Partial<HardcoverReading> = {}): HardcoverReading => ({
  isbns: ['9780441013593'],
  page,
  pages: 400,
  ...overrides,
})

describe('planProgressUpdates', () => {
  it('moves a book forward to the page read in Hardcover', () => {
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(150)]), [{ id: 'dune', page: 150 }])
  })

  it('never moves a book backwards or rewrites the same page', () => {
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(80)]), [])
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(100)]), [])
  })

  it('starts a book without a current page', () => {
    assert.deepEqual(planProgressUpdates([book('dune', { currentPage: null })], [reading(12)]), [{ id: 'dune', page: 12 }])
  })

  it('only touches books on the reading shelf that Readium already has', () => {
    const books = [book('want', { shelf: 'want', currentPage: null }), book('read', { shelf: 'read' })]
    assert.deepEqual(planProgressUpdates(books, [reading(150)]), [])
    assert.deepEqual(planProgressUpdates([], [reading(150)]), [])
  })

  it('matches by ISBN, ignoring books without one', () => {
    const books = [book('other', { isbn: '9788497593793' }), book('none', { isbn: null })]
    assert.deepEqual(planProgressUpdates(books, [reading(150)]), [])
  })

  it('matches any edition of the Hardcover book', () => {
    const entry = reading(150, { isbns: ['9788497593793', '9780441013593'] })
    assert.deepEqual(planProgressUpdates([book('dune')], [entry]), [{ id: 'dune', page: 150 }])
  })

  it('scales the page when the editions have different lengths', () => {
    assert.deepEqual(planProgressUpdates([book('dune', { pageCount: 600 })], [reading(200, { pages: 400 })]), [
      { id: 'dune', page: 300 },
    ])
  })

  it('uses the page as is when either length is unknown, never past the last page', () => {
    assert.deepEqual(planProgressUpdates([book('dune', { pageCount: null })], [reading(150, { pages: null })]), [
      { id: 'dune', page: 150 },
    ])
    assert.deepEqual(planProgressUpdates([book('dune', { pageCount: 300 })], [reading(350, { pages: null })]), [
      { id: 'dune', page: 300 },
    ])
  })

  it('rounds a fractional page from Hardcover', () => {
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(150.6, { pages: null })]), [{ id: 'dune', page: 151 }])
  })

  it('ignores empty progress and keeps the furthest of several reads', () => {
    assert.deepEqual(planProgressUpdates([book('dune', { currentPage: null })], [reading(0)]), [])
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(150), reading(220)]), [{ id: 'dune', page: 220 }])
  })
})

describe('fetchHardcoverReading', () => {
  type Call = { query: string; variables: Record<string, unknown>; authorization?: string }

  function hardcover(answers: unknown[], status = 200) {
    const calls: Call[] = []
    const fetchFn = async (_url: string, init?: { headers?: Record<string, string>; body?: string }) => {
      const body = JSON.parse(init?.body ?? '{}') as { query: string; variables: Record<string, unknown> }
      calls.push({ ...body, authorization: init?.headers?.authorization })
      const answer = answers[calls.length - 1]
      return { ok: status === 200, status, json: async () => answer }
    }
    return { fetchFn, calls }
  }

  const me = { data: { me: [{ id: 42 }] } }

  it('reads the books being read by the signed-in user, with their editions and progress', async () => {
    const { fetchFn, calls } = hardcover([
      me,
      {
        data: {
          user_books: [
            {
              book: { pages: 412, editions: [{ isbn_13: '9780441013593', isbn_10: null }, { isbn_13: null, isbn_10: '8497593790' }] },
              edition: { pages: 500 },
              user_book_reads: [{ progress_pages: 180, edition: { pages: 604 } }],
            },
            { book: { pages: 300, editions: [] }, edition: null, user_book_reads: [{ progress_pages: 20, edition: null }] },
            { book: { pages: 200, editions: [{ isbn_13: '9781234567897' }] }, edition: null, user_book_reads: [] },
          ],
        },
      },
    ])
    const readings = await fetchHardcoverReading(fetchFn, 'hc_at_token', ['9780441013593', '9788497593793'])
    assert.deepEqual(readings, [
      { isbns: ['9780441013593', '9788497593793'], page: 180, pages: 604 },
      { isbns: [], page: 20, pages: 300 },
    ])
    assert.equal(calls[0]?.authorization, 'Bearer hc_at_token')
    assert.match(calls[0]?.query ?? '', /\bme\b/)
    assert.deepEqual(calls[1]?.variables, {
      user_id: 42,
      isbn13: ['9780441013593', '9788497593793'],
      isbn10: ['0441013597', '8497593790'],
    })
    assert.match(calls[1]?.query ?? '', /status_id: \{ _eq: 2 \}/)
  })

  it('falls back to the edition and then the book length', async () => {
    const { fetchFn } = hardcover([
      me,
      {
        data: {
          user_books: [
            { book: { pages: 412, editions: [{ isbn_13: '9780441013593' }] }, edition: { pages: 500 }, user_book_reads: [{ progress_pages: 1, edition: null }] },
            { book: { pages: 412, editions: [{ isbn_13: '9780441013593' }] }, edition: null, user_book_reads: [{ progress_pages: 2 }] },
          ],
        },
      },
    ])
    const readings = await fetchHardcoverReading(fetchFn, 'hc_at_token', ['9780441013593'])
    assert.deepEqual(
      readings.map((r) => r.pages),
      [500, 412],
    )
  })

  it('asks nothing when no book has an ISBN', async () => {
    const { fetchFn, calls } = hardcover([])
    assert.deepEqual(await fetchHardcoverReading(fetchFn, 'hc_at_token', []), [])
    assert.equal(calls.length, 0)
  })

  it('reports a session without the library permission', async () => {
    const { fetchFn } = hardcover([{ error: 'insufficient_scope', scope: 'read:me:content' }], 403)
    await assert.rejects(fetchHardcoverReading(fetchFn, 'hc_at_token', ['9780441013593']), HardcoverScopeError)
  })

  it('fails on GraphQL errors or an unknown user', async () => {
    const errors = hardcover([me, { errors: [{ message: 'boom' }] }])
    await assert.rejects(fetchHardcoverReading(errors.fetchFn, 'hc_at_token', ['9780441013593']), /Hardcover/)
    const nobody = hardcover([{ data: { me: [] } }])
    await assert.rejects(fetchHardcoverReading(nobody.fetchFn, 'hc_at_token', ['9780441013593']), /Hardcover/)
  })
})
