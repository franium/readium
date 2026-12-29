import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { yearDays } from './year-days.ts'

const at = (month: number, day: number) => new Date(2026, month - 1, day, 20).getTime()
const NOW = at(3, 10)
const noted = (...pages: number[]): Book => {
  let from = 0
  const pageLog = pages.map((count, i) => ({ at: at(3, i + 1), from, to: (from += count) }))
  return { ...newBook({ id: 'a', title: 'A', authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'reading', at(2, 28)), pageLog }
}

describe('yearDays', () => {
  it('has every day of the year, and none of those to come', () => {
    const { months, read } = yearDays([], ['2025-12-31', '2026-01-01'], 2026, NOW)
    assert.deepEqual(months.map((m) => m.length), [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])
    assert.equal(read, 1)
    assert.deepEqual([months[0]?.[0], months[0]?.[1], months[2]?.[9], months[2]?.[10]], [2, 0, 0, null])
    assert.equal(yearDays([], [], 2024, NOW).months[1]?.length, 29)
  })

  it('shades a day next to the usual one', () => {
    const { months, shaded } = yearDays([noted(20, 20, 5, 60, 20)], ['2026-03-07'], 2026, NOW)
    assert.deepEqual(months[2]?.slice(0, 7), [2, 2, 1, 3, 2, 0, 2])
    assert.ok(shaded)
  })

  it('does not shade when nothing tells the days apart', () => {
    assert.equal(yearDays([], ['2026-03-01', '2026-03-02'], 2026, NOW).shaded, false)
  })
})
