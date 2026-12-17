import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type Shelf } from './book.ts'
import { monthSummary } from './month.ts'

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const book = (id: string, shelf: Shelf, extra: Partial<Book> = {}): Book => ({
  ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: 100, description: null }, shelf, 1),
  startedAt: null,
  finishedAt: null,
  ...extra,
})

describe('monthSummary', () => {
  const now = at(2026, 12, 17)

  it('sums the books finished this month, the latest first', () => {
    const summary = monthSummary(
      [
        book('a', 'read', { finishedAt: at(2026, 12, 1), rating: 4 }),
        book('b', 'read', { finishedAt: at(2026, 12, 9), rating: 5, pageCount: 250 }),
        book('c', 'read', { finishedAt: at(2025, 12, 5) }),
        book('d', 'read', { finishedAt: at(2026, 12, 3), pageCount: null }),
      ],
      now,
    )
    assert.deepEqual(summary.books.map((b) => b.id), ['b', 'd', 'a'])
    assert.equal(summary.finished, 3)
    assert.equal(summary.pages, 350)
    assert.equal(summary.averageRating, 4.5)
    assert.equal(summary.month, 'diciembre')
  })
  it('counts every reading of a book, but shows the book once', () => {
    const pastReads = [{ startedAt: at(2026, 12, 1), finishedAt: at(2026, 12, 3) }]
    const summary = monthSummary([book('a', 'read', { finishedAt: at(2026, 12, 15), startedAt: at(2026, 12, 10), pastReads })], now)
    assert.equal(summary.finished, 2)
    assert.equal(summary.pages, 200)
    assert.equal(summary.books.length, 1)
    assert.equal(summary.started, 2)
  })
  it('leaves out readings dated only by year', () => {
    const january = at(2026, 1, 20)
    const finishedAt = at(2026, 1, 1)
    const summary = monthSummary(
      [
        book('y', 'read', { finishedAt, finishedYearOnly: true }),
        book('p', 'reading', { pastReads: [{ startedAt: null, finishedAt, finishedYearOnly: true }] }),
      ],
      january,
    )
    assert.equal(summary.finished, 0)
  })
  it('counts the books started and the ones of the month before, across the year', () => {
    const january = at(2027, 1, 5)
    const summary = monthSummary(
      [
        book('a', 'reading', { startedAt: at(2027, 1, 2) }),
        book('b', 'dropped', { startedAt: at(2027, 1, 3) }),
        book('c', 'read', { startedAt: at(2026, 12, 1), finishedAt: at(2026, 12, 30) }),
      ],
      january,
    )
    assert.equal(summary.started, 2)
    assert.equal(summary.finished, 0)
    assert.equal(summary.averageRating, null)
    assert.deepEqual([summary.previousMonth, summary.previous], ['diciembre', 1])
  })
})
