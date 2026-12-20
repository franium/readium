import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type Shelf } from './book.ts'
import { wishList, wishListText } from './wish-list.ts'

const book = (title: string, shelf: Shelf, extra: Partial<Book> = {}): Book => ({
  ...newBook({ id: title, title, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, shelf, 1),
  ...extra,
})

describe('wish list', () => {
  it('keeps the books of Por leer not owned yet, by title', () => {
    const books = [
      book('Dune', 'want', { wanted: true }),
      book('Ébano', 'want', { wanted: true }),
      book('Carrie', 'want'),
      book('Abbadon', 'read', { wanted: true }),
      book('Babel', 'want', { wanted: true }),
    ]
    assert.deepEqual(wishList(books).map((b) => b.title), ['Babel', 'Dune', 'Ébano'])
  })
  it('writes each book with its authors and ISBN when known', () => {
    const books = [
      book('Dune', 'want', { wanted: true, authors: ['Frank Herbert'], isbn: '9788497596824' }),
      book('Anónimo', 'want', { wanted: true }),
    ]
    assert.equal(wishListText(books), 'Libros que me gustaría tener:\n\n• Anónimo\n• Dune — Frank Herbert\n  ISBN 9788497596824')
  })
})
