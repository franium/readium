import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type PageNote } from './book.ts'
import { finishForecast, forecastLine } from './pace.ts'

const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).getTime()
const now = at(12, 17, 20)
const reading = (pageLog: PageNote[], extra: Partial<Book> = {}): Book => ({
  ...newBook({ id: 'a', title: 'A', authors: [], coverUrl: null, publishedYear: null, pageCount: 300, description: null }, 'reading', at(12, 7)),
  currentPage: pageLog.at(-1)?.to ?? null,
  pageLog,
  ...extra,
})

describe('finishForecast', () => {
  it('goes on at the pace since the book was started, idle days included', () => {
    // 100 pages in 10 days, 200 to go.
    const book = reading([{ at: at(12, 8), from: 0, to: 60 }, { at: at(12, 15), from: 60, to: 100 }])
    assert.equal(finishForecast(book, now), new Date(2027, 0, 6, 12).getTime())
    assert.equal(forecastLine(book, now), 'A este ritmo, lo terminas hacia el 6 de enero.')
  })
  it('forgets the old pace of a book picked up again', () => {
    const log = [{ at: at(7, 2), from: 0, to: 20 }, { at: at(12, 7), from: 20, to: 30 }, { at: at(12, 16), from: 30, to: 120 }]
    // 100 pages in two weeks, 180 to go; the months it was left aside do not count.
    assert.equal(finishForecast(reading(log, { startedAt: at(7, 1) }), now), new Date(2027, 0, 12, 12).getTime())
    const steady = [{ at: at(12, 1), from: 0, to: 200 }, { at: at(12, 16), from: 200, to: 280 }]
    assert.equal(finishForecast(reading(steady, { startedAt: at(11, 1) }), now), new Date(2026, 11, 21, 12).getTime())
  })
  it('says tomorrow', () => {
    const book = reading([{ at: at(12, 16), from: 0, to: 250 }], { startedAt: at(12, 16) })
    assert.equal(forecastLine(book, now), 'A este ritmo, lo terminas mañana.')
  })
  it('keeps quiet without enough to go by', () => {
    const note = { at: at(12, 17), from: 0, to: 50 }
    assert.equal(finishForecast(reading([note], { startedAt: at(12, 17) }), now), null)
    assert.equal(finishForecast(reading([]), now), null)
    assert.equal(finishForecast(reading([note], { pageCount: null }), now), null)
    assert.equal(finishForecast(reading([{ ...note, to: 300 }]), now), null)
    assert.equal(finishForecast(reading([{ at: at(12, 8), from: 0, to: 40 }], { shelf: 'dropped' }), now), null)
    assert.equal(finishForecast(reading([{ at: at(11, 8), from: 0, to: 40 }], { startedAt: at(11, 1) }), now), null)
  })
})
