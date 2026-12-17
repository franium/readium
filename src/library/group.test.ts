import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type Shelf } from './book.ts'
import { groupSize, groupSummary, nextInGroup } from './group.ts'

function book(id: string, authors: string[], shelf: Shelf = 'want'): Book {
  return newBook({ id, title: id, authors, coverUrl: null, publishedYear: null, pageCount: null, description: null }, shelf, 1)
}

describe('groupSummary', () => {
  it('names the author next to the number of books and counts the ones read', () => {
    const books = [book('1', ['Dan Simmons'], 'read'), book('2', ['Dan Simmons'], 'reading'), book('3', ['Dan Simmons'], 'dropped')]
    assert.deepEqual(groupSummary(books), { detail: 'Dan Simmons · 3\u00a0libros', read: 1, total: 3 })
  })
  it('knows the same author however the name is written, and next to a co-author', () => {
    const books = [book('1', ['J. R. R. Tolkien']), book('2', ['Christopher Tolkien', 'J.R.R. TOLKIEN'])]
    assert.equal(groupSummary(books).detail, 'J. R. R. Tolkien · 2\u00a0libros')
  })
  it('does not name one author for books by several', () => {
    assert.equal(groupSummary([book('1', ['A']), book('2', ['B'])]).detail, 'Varios autores · 2\u00a0libros')
  })
  it('leaves out an unknown author', () => {
    assert.equal(groupSummary([book('1', ['A']), book('2', [])]).detail, 'A · 2\u00a0libros')
    assert.equal(groupSummary([book('1', [])]).detail, '1\u00a0libro')
  })
  it('has no author for an empty group', () => {
    assert.deepEqual(groupSummary([]), { detail: '0\u00a0libros', read: 0, total: 0 })
  })
})

describe('groupSize', () => {
  const pages = (id: string, pageCount: number | null): Book => ({ ...book(id, []), pageCount })
  it('adds up the pages of every book', () => {
    assert.equal(groupSize([pages('1', 1000), pages('2', 1456)]), '2\u00a0libros · 2.456 páginas en total')
  })
  it('does not call it a total while the pages of some book are unknown', () => {
    assert.equal(groupSize([pages('1', 600), pages('2', null)]), '2\u00a0libros · más de 600 páginas')
    assert.equal(groupSize([pages('1', null)]), '1\u00a0libro')
  })
})

describe('nextInGroup', () => {
  const ids = (...shelves: Shelf[]) => nextInGroup(shelves.map((shelf, index) => book(String(index + 1), [], shelf)))
  it('starts with the first book', () => {
    const next = ids('want', 'want')
    assert.equal(next?.book.id, '1')
    assert.equal(next?.started, false)
  })
  it('goes on with the book being read, else with the first one waiting', () => {
    assert.equal(ids('read', 'want', 'reading')?.book.id, '3')
    const next = ids('read', 'dropped', 'want', 'want')
    assert.equal(next?.book.id, '3')
    assert.equal(next?.started, true)
  })
  it('has none when no book is left to read', () => {
    assert.equal(ids('read', 'dropped'), null)
  })
})
