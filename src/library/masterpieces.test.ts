import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { moveToShelf, newBook, rateBook, setMasterpiece, type Book } from './book.ts'
import { isMasterpiece, masterpieces } from './masterpieces.ts'

const read = (id: string, rating: number | null = 5): Book => ({
  ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'read', 1),
  rating,
})

describe('masterpieces', () => {
  it('marks only a book with five stars, and leaves its rating as it is', () => {
    const marked = setMasterpiece(read('a'), true, 2)
    assert.ok(isMasterpiece(marked))
    assert.deepEqual([marked.rating, marked.updatedAt], [5, 2])
    assert.equal(setMasterpiece(marked, false, 3).masterpiece, undefined)
    assert.throws(() => setMasterpiece(read('b', 4.75), true, 2), RangeError)
  })

  it('loses the mark with a lower rating, and keeps it when read again', () => {
    const marked = setMasterpiece(read('a'), true, 2)
    assert.equal(rateBook(marked, 4.75, 3).masterpiece, undefined)
    assert.equal(rateBook(marked, null, 3).masterpiece, undefined)
    assert.ok(isMasterpiece(moveToShelf(marked, 'reading', 3)))
    // An import can bring a lower rating without knowing of the mark.
    assert.ok(!isMasterpiece({ ...marked, rating: 4 }))
  })

  it('lists the latest finished first', () => {
    const of = (id: string, finishedAt: number | null) => ({ ...setMasterpiece(read(id), true, 2), finishedAt })
    assert.deepEqual(masterpieces([of('undated', null), of('old', 10), read('five'), of('new', 20)]).map(({ id }) => id), ['new', 'old', 'undated'])
  })
})
