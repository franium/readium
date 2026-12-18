import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook } from './book.ts'
import { isLongLoan, lentBooks, lentFor, loanReminders } from './loans.ts'

const DAY = 86_400_000

describe('loans', () => {
  it('says how long ago', () => {
    assert.deepEqual([0, 1, 5, 31, 95, 400, 800].map((days) => lentFor(0, days * DAY + 1)), ['hoy', 'ayer', 'hace 5 días', 'hace un mes', 'hace 3 meses', 'hace más de un año', 'hace 2 años'])
  })
  it('lists the books lent, the longest away first', () => {
    const book = (id: string, at?: number) => ({ ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'read', 1), ...(at !== undefined && { lentTo: { name: 'E', at } }) })
    assert.deepEqual(lentBooks([book('a', 5), book('b'), book('c', 2)]).map((b) => b.id), ['c', 'a'])
  })
  it('turns long after two months, and is reminded that morning if still ahead', () => {
    assert.deepEqual([isLongLoan(0, 59 * DAY), isLongLoan(0, 60 * DAY)], [false, true])
    const at = new Date(2026, 0, 10, 18).getTime()
    const book = { ...newBook({ id: 'a', title: 'Dune', authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'read', 1), lentTo: { name: 'Elena', at } }
    const [reminder] = loanReminders([book], at)
    assert.deepEqual(reminder, { id: 'a', date: new Date(2026, 2, 11, 11).getTime(), title: 'Dune', name: 'Elena' })
    assert.deepEqual(loanReminders([book], at + 61 * DAY), [])
  })
})
