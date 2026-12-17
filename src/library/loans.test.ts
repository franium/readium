import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook } from './book.ts'
import { lentBooks, lentFor } from './loans.ts'

const DAY = 86_400_000

describe('loans', () => {
  it('says how long ago', () => {
    assert.deepEqual([0, 1, 5, 31, 95, 400, 800].map((days) => lentFor(0, days * DAY + 1)), ['hoy', 'ayer', 'hace 5 días', 'hace un mes', 'hace 3 meses', 'hace más de un año', 'hace 2 años'])
  })
  it('lists the books lent, the longest away first', () => {
    const book = (id: string, at?: number) => ({ ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'read', 1), ...(at !== undefined && { lentTo: { name: 'E', at } }) })
    assert.deepEqual(lentBooks([book('a', 5), book('b'), book('c', 2)]).map((b) => b.id), ['c', 'a'])
  })
})
