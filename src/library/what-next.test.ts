import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type Shelf } from './book.ts'
import { ANY_MOOD, fitsMood, inDrawnOrder, readyToRead } from './what-next.ts'

const book = (id: string, shelf: Shelf = 'want', extra: Partial<Book> = {}): Book => ({
  ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: 300, description: null }, shelf, 1),
  ...extra,
})
const ids = (books: Book[]) => books.map((b) => b.id)

describe('readyToRead', () => {
  it('leaves out what is not waiting at home', () => {
    assert.deepEqual(ids(readyToRead([book('a'), book('b', 'read'), book('c', 'want', { wanted: true }), book('d', 'want', { lentTo: { name: 'Ana', at: 1 } })])), ['a'])
  })
  it('does not skip a volume of a series that waits or is being read', () => {
    const volume = (id: string, position: number, shelf: Shelf = 'want') => book(id, shelf, { series: { name: 'Dune', position } })
    assert.deepEqual(ids(readyToRead([volume('d3', 3), volume('d2', 2), volume('d1', 1, 'read')])), ['d2'])
    assert.deepEqual(ids(readyToRead([volume('d2', 2), volume('d1', 1, 'reading')])), [])
  })
})

describe('fitsMood', () => {
  it('goes by topic, length and format, and a book that does not say does not fit', () => {
    const short = book('s', 'want', { pageCount: 249, topics: ['fantasy'], format: 'ebook' })
    assert.equal(fitsMood(short, ANY_MOOD), true)
    assert.equal(fitsMood(short, { topic: 'fantasy', length: 'short', format: 'ebook' }), true)
    assert.equal(fitsMood(short, { ...ANY_MOOD, topic: 'horror' }), false)
    assert.deepEqual([250, 449, 450].map((pageCount) => fitsMood(book('b', 'want', { pageCount }), { ...ANY_MOOD, length: 'medium' })), [true, true, false])
    assert.equal(fitsMood(book('b', 'want', { pageCount: null }), { ...ANY_MOOD, length: 'short' }), false)
    assert.equal(fitsMood(book('b'), { ...ANY_MOOD, format: 'paper' }), false)
  })
})

describe('inDrawnOrder', () => {
  const books = Array.from({ length: 20 }, (_, i) => book(`ol:OL${i}W`))
  it('keeps every book once, in the same order for the same seed', () => {
    assert.deepEqual(ids(inDrawnOrder(books, 7)).sort(), ids(books).sort())
    assert.deepEqual(ids(inDrawnOrder(books, 7)), ids(inDrawnOrder([...books].reverse(), 7)))
  })
  it('gives every book its turn to be first', () => {
    const firsts = new Set(Array.from({ length: 2000 }, (_, seed) => inDrawnOrder(books, seed * 7919)[0]?.id))
    assert.equal(firsts.size, 20)
  })
})
