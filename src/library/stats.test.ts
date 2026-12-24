import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type Shelf } from './book.ts'
import { readerStatistics } from './stats.ts'

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const now = at(2026, 12, 17)
const book = (id: string, shelf: Shelf, extra: Partial<Book> = {}): Book => ({
  ...newBook({ id, title: id, authors: ['A'], coverUrl: null, publishedYear: null, pageCount: 100, description: null }, shelf, 1),
  startedAt: null,
  finishedAt: null,
  ...extra,
})

describe('readerStatistics', () => {
  it('counts every year, topic, author and format of what was read', () => {
    const stats = readerStatistics(
      [
        book('a', 'read', { startedAt: at(2026, 3, 1), finishedAt: at(2026, 3, 11), topics: ['fantasy'], format: 'ebook', rating: 4 }),
        book('b', 'read', { startedAt: at(2025, 1, 1), finishedAt: at(2025, 1, 3), topics: ['fantasy', 'classics'], rating: 5, pastReads: [{ startedAt: at(2020, 1, 1), finishedAt: at(2020, 1, 31) }] }),
        book('c', 'read', { finishedAt: at(2026, 5, 1), authors: ['B'], format: 'paper' }),
        book('d', 'want', { topics: ['horror'] }),
      ],
      now,
    )
    assert.deepEqual(stats.years, [{ year: 2026, books: 2, pages: 200 }, { year: 2025, books: 1, pages: 100 }, { year: 2020, books: 1, pages: 100 }])
    assert.deepEqual(stats.topics.map((t) => [t.topic, t.books]), [['fantasy', 2], ['classics', 1]])
    assert.deepEqual(stats.authors, [{ name: 'A', books: 2 }])
    assert.deepEqual(stats.formats, { ebook: 1, paper: 1 })
    assert.equal(stats.averageRating, 4.5)
    assert.equal(stats.medianDays, 10)
  })
  it('tells the pace of the last month from the pages noted', () => {
    const log = [{ at: at(2026, 12, 1), from: 0, to: 300 }, { at: at(2026, 12, 10), from: 300, to: 600 }, { at: at(2026, 10, 1), from: 0, to: 900 }]
    assert.equal(readerStatistics([book('a', 'reading', { pageLog: log })], now).pagesPerDay, 20)
    assert.equal(readerStatistics([book('a', 'reading', { pageLog: log })], now).paceDays, 30)
    // Five days with Readium: the 25 before them do not count.
    const recent = readerStatistics([book('a', 'reading', { startedAt: at(2026, 12, 13), pageLog: [{ at: at(2026, 12, 17), from: 0, to: 400 }] })], now)
    assert.deepEqual([recent.pagesPerDay, recent.paceDays], [80, 5])
    const empty = readerStatistics([], now)
    assert.deepEqual([empty.pagesPerDay, empty.medianDays, empty.averageRating, empty.years], [null, null, null, []])
  })
})
