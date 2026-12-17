import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { finishLine } from './finish.ts'

const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).getTime()
const read = (id: string, startedAt: number | null, finishedAt: number): Book => ({
  ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'read', 1),
  startedAt,
  finishedAt,
})

describe('finishLine', () => {
  it('says how many books the year has and how long this one took', () => {
    const first = read('a', at(12, 14, 23), at(12, 17, 8))
    assert.equal(finishLine(first, [first]), 'Es el primer libro que terminas en 2026. Lo leíste en 3 días.')
    const second = read('b', at(12, 17, 9), at(12, 17, 20))
    assert.equal(finishLine(second, [first, second]), 'Ya llevas 2 libros leídos en 2026. Este lo terminaste en un día.')
  })
  it('leaves out the days when the start is unknown', () => {
    const book = read('a', null, at(3, 1))
    assert.equal(finishLine(book, [book]), 'Es el primer libro que terminas en 2026.')
  })
  it('counts days by the calendar across the change to summer time', () => {
    const book = read('a', at(3, 28, 23), at(3, 30, 1))
    assert.match(finishLine(book, [book]), /en 2 días/)
  })
})
