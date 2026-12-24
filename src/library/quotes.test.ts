import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { libraryQuotes, quoteText } from './quotes.ts'

const book = (id: string, title: string, quotes?: Book['quotes']): Book => ({
  ...newBook({ id, title, authors: ['Frank Herbert'], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'read', 1),
  ...(quotes && { quotes }),
})
const books = [
  book('a', 'Dune', [{ id: 'q1', text: 'El miedo mata la mente.', page: 12 }, { id: 'q30', text: 'Otra', page: null }]),
  book('b', 'Emma', [{ id: 'q20', text: '¡Qué día!', page: 3 }]),
  book('c', 'Sin citas'),
]
const ids = (query?: string) => libraryQuotes(books, query).map(({ quote }) => quote.id)

describe('libraryQuotes', () => {
  it('lists the latest first', () => assert.deepEqual(ids(), ['q30', 'q20', 'q1']))
  it('finds them by text, title or author, whatever the case and accents', () => {
    assert.deepEqual(ids('QUE DIA'), ['q20'])
    assert.deepEqual(ids('dune'), ['q30', 'q1'])
    assert.equal(ids('herbert').length, 3)
    assert.deepEqual(ids('nada'), [])
  })
})

describe('quoteText', () => {
  it('says where it comes from, without doubling the quotation marks', () => {
    const dune = book('a', 'Dune')
    assert.equal(quoteText({ id: 'q1', text: 'El miedo mata la mente.', page: 12 }, dune), '“El miedo mata la mente.”\n\nFrank Herbert, Dune (pág. 12)')
    assert.equal(quoteText({ id: 'q1', text: '«Hola»', page: null }, { ...dune, authors: [] }), '«Hola»\n\nDune')
  })
})
