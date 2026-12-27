import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { filingSummary } from './filing.ts'

const book = (changes: Partial<Book> = {}): Book => ({
  ...newBook({ id: '1', title: 'A', authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'read', 1),
  ...changes,
})

describe('filingSummary', () => {
  it('says how the book is filed, in the order of its sections', () => {
    const filed = book({ series: { name: 'The Witcher', position: 3 }, topics: ['fantasy'], format: 'paper' })
    assert.equal(filingSummary(filed, ['Favoritos']), 'The Witcher · Fantasía · Favoritos · Papel')
  })
  it('counts the topics and collections when there are several', () => {
    assert.equal(filingSummary(book({ topics: ['fantasy', 'scifi'] }), ['A', 'B', 'C']), '2\u00a0temas · 3\u00a0colecciones')
  })
  it('says who has the book, which must not stay hidden', () => {
    assert.equal(filingSummary(book({ format: 'paper', lentTo: { name: 'Marta', at: 1 } }), []), 'Papel · Prestado a Marta')
  })
  it('is null when nothing is filed yet', () => {
    assert.equal(filingSummary(book({ series: null, topics: [] }), []), null)
  })
})
