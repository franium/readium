import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book } from '../library/book.ts'
import { fetchHardcoverLibrary, fromHardcoverLibrary, onlyNewBooks, readYear, readYearsOf, type HardcoverUserBook } from './hardcover-import.ts'
import { HardcoverScopeError } from './hardcover-progress.ts'

const NOON = (day: string) => new Date(`${day}T12:00:00`).getTime()

const road: HardcoverUserBook = {
  status_id: 2,
  rating: null,
  date_added: '2026-12-10',
  last_read_date: null,
  book: {
    id: 1180,
    title: 'La Carretera',
    description: 'Un padre y su hijo.',
    release_year: 2006,
    pages: 240,
    image: { url: 'https://assets.hardcover.app/road.jpg' },
    cached_contributors: [{ author: { name: 'Cormac McCarthy' } }, { author: { name: 'Luis Murillo' }, contribution: 'Translator' }],
  },
  edition: { isbn_13: '9789563163780', isbn_10: null, pages: 240, image: null },
  user_book_reads: [{ started_at: '2026-12-11', finished_at: null, progress_pages: 171 }],
}

const thrones: HardcoverUserBook = {
  status_id: 3,
  rating: 4.5,
  date_added: '2018-10-01',
  last_read_date: '2018-11-30',
  book: { id: 42, title: 'A Game of Thrones', description: null, release_year: 1996, pages: 694, image: null, cached_contributors: [{ author: { name: 'George R. R. Martin' } }] },
  edition: { isbn_13: null, isbn_10: '0553588486', pages: 835, image: { url: 'https://assets.hardcover.app/got.jpg' } },
  user_book_reads: [{ started_at: null, finished_at: '2018-11-29', progress_pages: null }],
}

describe('fromHardcoverLibrary', () => {
  it('turns a book being read into a Leyendo book with its start date and page', () => {
    const [book] = fromHardcoverLibrary([road])
    assert.deepEqual(book, {
      id: 'hc:1180',
      title: 'La Carretera',
      authors: ['Cormac McCarthy'],
      coverUrl: 'https://assets.hardcover.app/road.jpg',
      publishedYear: 2006,
      pageCount: 240,
      description: 'Un padre y su hijo.',
      isbn: '9789563163780',
      shelf: 'reading',
      rating: null,
      addedAt: NOON('2026-12-10'),
      startedAt: NOON('2026-12-11'),
      finishedAt: null,
      currentPage: 171,
      notes: null,
      pastReads: [],
      updatedAt: NOON('2026-12-11'),
    })
  })

  it('turns a read book into a Leídos book with its finish date and a whole-star rating', () => {
    const [book] = fromHardcoverLibrary([thrones])
    assert.equal(book?.shelf, 'read')
    assert.equal(book?.finishedAt, NOON('2018-11-29'))
    assert.equal(book?.currentPage, null)
    assert.equal(book?.rating, 5)
    assert.equal(book?.isbn, '9780553588484')
    assert.equal(book?.pageCount, 835)
    assert.equal(book?.coverUrl, 'https://assets.hardcover.app/got.jpg')
  })

  it('uses the title of the edition the user has, not the original work title', () => {
    const contempt = { ...thrones, book: { ...thrones.book!, title: 'The Time of Contempt' } }
    const edition = { isbn_13: '9788496173101', isbn_10: null, pages: 256, title: 'Tiempo de odio', image: null }
    assert.equal(fromHardcoverLibrary([{ ...contempt, edition }])[0]?.title, 'Tiempo de odio')
    const read = { started_at: null, finished_at: null, progress_pages: null, edition: { ...edition, title: 'Tiempo de desprecio' } }
    assert.equal(fromHardcoverLibrary([{ ...contempt, edition, user_book_reads: [read] }])[0]?.title, 'Tiempo de desprecio')
    assert.equal(fromHardcoverLibrary([{ ...contempt, edition: { ...edition, title: '  ' } }])[0]?.title, 'The Time of Contempt')
  })

  it('falls back to the last read date, and keeps a page inside the book', () => {
    const [finished] = fromHardcoverLibrary([{ ...thrones, user_book_reads: [] }])
    assert.equal(finished?.finishedAt, NOON('2018-11-30'))
    const [ahead] = fromHardcoverLibrary([{ ...road, user_book_reads: [{ started_at: null, finished_at: null, progress_pages: 900 }] }])
    assert.equal(ahead?.currentPage, 240)
    assert.equal(ahead?.startedAt, NOON('2026-12-10'))
  })

  it('skips want-to-read and other statuses, books without a title, and drops unrated or zero ratings', () => {
    const books = fromHardcoverLibrary([
      { ...road, status_id: 1 },
      { ...road, status_id: 5 },
      { ...road, book: { ...road.book!, title: '' } },
      { ...thrones, rating: 0 },
    ])
    assert.equal(books.length, 1)
    assert.equal(books[0]?.rating, null)
  })

  it('reads a rating sent as text', () => {
    assert.equal(fromHardcoverLibrary([{ ...thrones, rating: '3.5' as unknown as number }])[0]?.rating, 4)
  })
})

describe('onlyNewBooks', () => {
  const saved = (overrides: Partial<Book>): Book =>
    ({ ...fromHardcoverLibrary([road])[0], id: 'g:abc', isbn: null, title: 'Otro', authors: ['Otra'], ...overrides }) as Book

  it('keeps only books Readium does not have under any id, ISBN or title and author', () => {
    const imported = fromHardcoverLibrary([road, thrones])
    assert.equal(onlyNewBooks(imported, []).length, 2)
    assert.deepEqual(onlyNewBooks(imported, [saved({ id: 'hc:1180' })]).map((b) => b.id), ['hc:42'])
    assert.deepEqual(onlyNewBooks(imported, [saved({ isbn: '9780553588484' })]).map((b) => b.id), ['hc:1180'])
    assert.deepEqual(onlyNewBooks(imported, [saved({ title: 'La carretera', authors: ['Cormac McCarthy'] })]).map((b) => b.id), ['hc:42'])
  })

  it('adds a book Hardcover holds twice (duplicate records) only once', () => {
    const twice = fromHardcoverLibrary([road, { ...road, book: { ...road.book!, id: 999 } }])
    assert.deepEqual(onlyNewBooks(twice, []).map((b) => b.id), ['hc:1180'])
  })
})

describe('readYear', () => {
  const NOW = NOON('2026-12-14')

  it('is the finish year of a read book, and only that: no guessing from when it was added', () => {
    const [read] = fromHardcoverLibrary([thrones])
    assert.equal(readYear(read!, NOW), 2018)
    assert.equal(readYear({ ...read!, finishedAt: null, startedAt: NOON('2025-03-01') }, NOW), null)
    assert.equal(readYear({ ...read!, finishedAt: null, addedAt: NOON('2024-07-09') }, NOW), null)
  })

  it('is the current year for a book being read', () => {
    const [reading] = fromHardcoverLibrary([road])
    assert.equal(readYear({ ...reading!, startedAt: NOON('2025-01-01') }, NOW), 2026)
  })

  it('lists the years present, newest first, without repeats', () => {
    const undated = { ...thrones, last_read_date: null, user_book_reads: [], book: { ...thrones.book!, id: 8 } }
    const books = fromHardcoverLibrary([road, thrones, { ...thrones, book: { ...thrones.book!, id: 7 } }, undated])
    assert.deepEqual(readYearsOf(books, NOW), [2026, 2018])
  })
})

describe('fetchHardcoverLibrary', () => {
  function hardcover(answers: unknown[], status = 200) {
    const calls: { query: string; variables: Record<string, unknown> }[] = []
    const fetchFn = async (_url: string, init?: { body?: string }) => {
      calls.push(JSON.parse(init?.body ?? '{}'))
      return { ok: status === 200, status, json: async () => answers[calls.length - 1] }
    }
    return { fetchFn, calls }
  }

  it('asks for the signed-in user’s reading and read books', async () => {
    const { fetchFn, calls } = hardcover([{ data: { me: [{ id: 7 }] } }, { data: { user_books: [road] } }])
    assert.deepEqual(await fetchHardcoverLibrary(fetchFn, 'hc_at_token'), [road])
    assert.deepEqual(calls[1]?.variables, { user_id: 7 })
    assert.match(calls[1]?.query ?? '', /status_id: \{ _in: \[2, 3\] \}/)
    // Most recently touched first: what Readest synced lately sits at the top of the picker.
    assert.match(calls[1]?.query ?? '', /order_by: \{ updated_at: desc \}/)
    assert.match(calls[1]?.query ?? '', /edition \{ title isbn_13/)
  })

  it('reports a session without the library permission', async () => {
    const { fetchFn } = hardcover([{ error: 'insufficient_scope' }], 403)
    await assert.rejects(fetchHardcoverLibrary(fetchFn, 'hc_at_token'), HardcoverScopeError)
  })
})
