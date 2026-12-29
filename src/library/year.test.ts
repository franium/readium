import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { yearSummary } from './year.ts'

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const read = (id: string, finishedAt: number, extra: Partial<Book> = {}): Book => ({
  ...newBook({ id, title: id, authors: ['A'], coverUrl: null, publishedYear: null, pageCount: 100, description: null }, 'read', 1),
  startedAt: null,
  finishedAt,
  ...extra,
})

describe('yearSummary', () => {
  it('tells the year and nothing of the others', () => {
    const summary = yearSummary(
      [
        read('a', at(2026, 3, 1), { rating: 4 }),
        read('b', at(2026, 3, 9), { rating: 5, pageCount: 700, authors: ['B'] }),
        read('c', at(2026, 5, 9)),
        read('d', at(2025, 5, 9), { rating: 5, pageCount: 900 }),
        read('e', at(2026, 1, 1), { finishedYearOnly: true, authors: [] }),
      ],
      ['2025-12-31', '2026-01-01', '2026-03-28', '2026-03-29', '2026-03-30'],
      2026,
    )
    assert.equal(summary.finished, 4)
    assert.equal(summary.pages, 1000)
    assert.equal(summary.averageRating, 4.5)
    assert.deepEqual(summary.months, [0, 0, 2, 0, 1, 0, 0, 0, 0, 0, 0, 0])
    assert.equal(summary.bestMonth, 2)
    assert.deepEqual(summary.favourites.map((b) => b.id), ['b', 'a'])
    assert.equal(summary.longest?.id, 'b')
    assert.deepEqual(summary.author, { name: 'A', books: 2 })
    assert.deepEqual([summary.daysRead, summary.longestStreak], [4, 3])
  })
  it('puts a masterpiece before the other five stars', () => {
    const five = (id: string, extra: Partial<Book> = {}) => read(id, at(2026, 1, 5), { rating: 5, ...extra })
    assert.deepEqual(yearSummary([five('a'), five('b', { masterpiece: true })], [], 2026).favourites.map((b) => b.id), ['b', 'a'])
  })
  it('names no best month or author when they tie, and stands an empty year', () => {
    const tied = yearSummary([read('a', at(2026, 1, 5)), read('b', at(2026, 2, 5), { authors: ['B'] })], [], 2026)
    assert.deepEqual([tied.bestMonth, tied.author], [null, null])
    const empty = yearSummary([], [], 2026)
    assert.deepEqual([empty.finished, empty.longest, empty.longestStreak], [0, null, 0])
  })
})
