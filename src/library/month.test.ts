import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { moveToShelf, newBook, setCurrentPage, setStartedAt, type Book, type Shelf } from './book.ts'
import { dayKey, monthFigures, monthSummary, readingMonth, readingWeek, streakCheer } from './month.ts'

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const book = (id: string, shelf: Shelf, extra: Partial<Book> = {}): Book => ({
  ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: 100, description: null }, shelf, 1),
  startedAt: null,
  finishedAt: null,
  ...extra,
})

describe('monthSummary', () => {
  const now = at(2026, 12, 17)

  it('keeps a morning note in the reading when its start is set to that same day', () => {
    const morning = (hour: number) => new Date(2026, 10, 30, hour).getTime()
    const noted = setCurrentPage(book('a', 'reading', { startedAt: morning(9), pageCount: 300 }), 100, morning(10))
    // The date dialog gives the day at noon, after the note.
    const moved = setStartedAt(noted, morning(12), morning(13))
    const finished = moveToShelf(setCurrentPage(moved, 150, at(2026, 12, 5)), 'read', at(2026, 12, 10))
    assert.equal(monthSummary([finished], now).pages, 200)
  })

  it('does not take the pages of an earlier reading from a re-read with no start date', () => {
    const reread = book('a', 'read', {
      finishedAt: at(2026, 12, 10),
      pageLog: [{ at: at(2024, 1, 5), from: 0, to: 100 }],
      pastReads: [{ startedAt: at(2024, 1, 1), finishedAt: at(2024, 1, 10) }],
    })
    assert.equal(monthSummary([reread], now).pages, 100)
  })

  it('sums the books finished this month', () => {
    const summary = monthSummary(
      [
        book('a', 'read', { finishedAt: at(2026, 12, 1), rating: 4 }),
        book('b', 'read', { finishedAt: at(2026, 12, 9), rating: 5, pageCount: 250 }),
        book('c', 'read', { finishedAt: at(2025, 12, 5) }),
        book('d', 'read', { finishedAt: at(2026, 12, 3), pageCount: null }),
      ],
      now,
    )
    assert.equal(summary.finished, 3)
    assert.equal(summary.pages, 350)
    assert.equal(summary.month, 'diciembre')
  })
  it('counts every reading of a book', () => {
    const pastReads = [{ startedAt: at(2026, 12, 1), finishedAt: at(2026, 12, 3) }]
    const summary = monthSummary([book('a', 'read', { finishedAt: at(2026, 12, 15), startedAt: at(2026, 12, 10), pastReads })], now)
    assert.equal(summary.finished, 2)
    assert.equal(summary.pages, 200)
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
  it('adds the pages of books still being read: those noted this month, or all of one started in it', () => {
    const noted = setCurrentPage(
      setCurrentPage(book('a', 'reading', { startedAt: at(2026, 11, 20) }), 30, at(2026, 11, 28)),
      50,
      at(2026, 12, 2),
    )
    const fresh = book('b', 'reading', { startedAt: at(2026, 12, 3), currentPage: 12 })
    const unknown = book('c', 'reading', { startedAt: at(2026, 10, 3), currentPage: 80 })
    assert.equal(monthSummary([noted, fresh, unknown], now).pages, 20 + 12)
  })
  it('does not count again the pages noted before the month of a book finished in it', () => {
    const noted = setCurrentPage(book('a', 'reading', { startedAt: at(2026, 11, 20) }), 30, at(2026, 11, 28))
    assert.equal(monthSummary([moveToShelf(noted, 'read', at(2026, 12, 4))], now).pages, 70)
  })
})

describe('monthFigures', () => {
  it('counts the finished books, those being read and the pages', () => {
    assert.deepEqual(monthFigures({ finished: 1, pages: 484 }, 2), { books: '1\u00a0terminado · 2\u00a0activos', pages: '484 págs.' })
    assert.deepEqual(monthFigures({ finished: 3, pages: 12894 }, 1), { books: '3\u00a0terminados · 1\u00a0activo', pages: '12.894 págs.' })
    assert.deepEqual(monthFigures({ finished: 0, pages: 0 }, 0), { books: '0\u00a0terminados · 0\u00a0activos', pages: '0 págs.' })
  })
})

describe('readingWeek', () => {
  // Thursday.
  const now = at(2026, 12, 17)
  const days = (...list: number[]) => list.map((day) => dayKey(at(2026, 12, day)))

  it('marks the days said to be read, from Monday to Sunday', () => {
    const week = readingWeek(days(13, 14, 16), now)
    assert.equal(week.days.map((d) => (d.read ? 'x' : '-')).join(''), 'x-x----')
    assert.deepEqual(week.days.map((d) => d.when), ['past', 'past', 'past', 'today', 'future', 'future', 'future'])
  })
  it('counts the days in a row, across weeks, and waits for today', () => {
    assert.equal(readingWeek(days(12, 13, 14, 15, 16), now).streak, 5)
    assert.equal(readingWeek(days(12, 13, 14, 15, 16, 17), now).streak, 6)
    assert.equal(readingWeek(days(12, 13, 14, 15, 16), at(2026, 12, 18)).streak, 0)
    assert.equal(readingWeek([], now).streak, 0)
  })
  it('names a day by its local date', () => {
    assert.equal(dayKey(new Date(2026, 0, 5, 0, 1).getTime()), '2026-01-05')
    assert.equal(dayKey(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05')
  })
})

describe('streakCheer', () => {
  it('speaks only on the days worth it', () => {
    const spoken = Array.from({ length: 401 }, (_, n) => n).filter((n) => streakCheer(n) !== null)
    assert.deepEqual(spoken, [3, 7, 14, 30, 50, 100, 200, 300, 365, 400])
  })
})

describe('readingMonth', () => {
  // Monday 21 December 2026.
  const now = at(2026, 12, 21)

  it('lays the month out from Monday, with yesterday in reach', () => {
    const month = readingMonth(['2026-12-20', '2026-12-01', '2026-11-30'], now)
    assert.equal(month.title, 'diciembre de 2026')
    assert.equal(month.weeks.length, 5)
    // 1 December 2026 is a Tuesday.
    assert.equal(month.weeks[0]?.[0], null)
    assert.equal(month.weeks[0]?.[1]?.day, 1)
    assert.equal(month.weeks[2]?.[6]?.day, 20)
    assert.deepEqual(
      [month.weeks[2]?.[6]?.read, month.weeks[2]?.[6]?.when, month.weeks[3]?.[0]?.when, month.weeks[3]?.[1]?.when],
      [true, 'past', 'today', 'future'],
    )
    assert.equal(month.weeks[4]?.[3]?.day, 31)
    assert.equal(month.weeks[4]?.at(-1), null)
    assert.equal(month.read, 2)
  })

  it('goes back to the months before, across the year', () => {
    const month = readingMonth(['2026-11-30'], at(2027, 1, 5), -2)
    assert.equal(month.title, 'noviembre de 2026')
    assert.equal(month.read, 1)
    assert.ok(month.weeks.flat().every((day) => day === null || day.when === 'past'))
  })
})
