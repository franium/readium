import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type Shelf } from './book.ts'
import { finishLabel, historyBalance, historyMonths, historyYears, readingHistory } from './history.ts'

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const book = (id: string, shelf: Shelf, extra: Partial<Book> = {}): Book => ({
  ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: 100, description: null }, shelf, 1),
  startedAt: null,
  finishedAt: null,
  ...extra,
})
const outline = (books: Book[], year: number | null) =>
  historyMonths(readingHistory(books, year)).map(({ title, entries }) => [title, entries.map((e) => e.book.id)])

describe('reading history', () => {
  const books = [
    book('nov', 'read', { finishedAt: at(2026, 11, 3), rating: 4 }),
    book('dec1', 'read', { finishedAt: at(2026, 12, 1), rating: 5, pageCount: 284 }),
    // Started in June, so its stored date is later than January 1st.
    book('some day', 'read', { finishedAt: at(2026, 6, 2), startedAt: at(2026, 6, 2), finishedYearOnly: true }),
    book('undated', 'read'),
    book('dec12', 'read', { finishedAt: at(2026, 12, 12), startedAt: at(2026, 12, 6), pageCount: 500 }),
    book('old', 'read', { finishedAt: at(2025, 12, 5) }),
    book('open', 'reading', { startedAt: at(2026, 12, 2) }),
    book('want', 'want'),
    book('dropped', 'dropped'),
  ]

  it('groups a year by month, the latest first, with the books of unknown day at its end', () => {
    assert.deepEqual(outline(books, 2026), [
      ['Diciembre 2026', ['dec12', 'dec1']],
      ['Noviembre 2026', ['nov']],
      ['2026, sin día exacto', ['some day']],
    ])
  })

  it('shows every year in Todo, and the books without a date last', () => {
    assert.deepEqual(outline(books, null).slice(3), [
      ['Diciembre 2025', ['old']],
      ['Sin fecha', ['undated']],
    ])
  })

  it('knows the years with something read, past readings included', () => {
    const twice = book('a', 'want', { pastReads: [{ startedAt: null, finishedAt: at(2019, 3, 1) }] })
    assert.deepEqual(historyYears([...books, twice]), [2026, 2025, 2019])
  })

  it('adds up each month', () => {
    const [december] = historyMonths(readingHistory(books, 2026))
    assert.equal(december?.pages, 784)
  })

  it('counts a book read twice in each reading, with its rating once', () => {
    const twice = book('a', 'read', { finishedAt: at(2026, 12, 1), rating: 2, pastReads: [{ startedAt: null, finishedAt: at(2026, 3, 1) }] })
    const rereading = book('b', 'reading', { rating: 5, pastReads: [{ startedAt: null, finishedAt: at(2026, 2, 1) }] })
    const entries = readingHistory([twice, rereading], 2026)
    assert.equal(new Set(entries.map((e) => e.key)).size, 3)
    assert.deepEqual(historyBalance(entries), { finished: 3, pages: 300, averageRating: 3.5 })
  })

  it('says when a reading ended and how long it took, as far as it is known', () => {
    const label = (extra: Partial<Book>) => finishLabel(readingHistory([book('a', 'read', extra)], null)[0]!)
    assert.equal(label({ startedAt: at(2026, 12, 6), finishedAt: at(2026, 12, 12) }), '12 dic · 6 días')
    assert.equal(label({ startedAt: at(2026, 12, 12), finishedAt: at(2026, 12, 12) }), '12 dic · 1 día')
    assert.equal(label({ finishedAt: at(2026, 12, 12) }), '12 dic')
    assert.equal(label({ startedAt: at(2026, 6, 2), finishedAt: at(2026, 6, 2), finishedYearOnly: true }), null)
    assert.equal(label({}), null)
  })
})
