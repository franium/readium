import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book } from '../library/book.ts'
import { planProgressUpdates, type HardcoverReading } from './hardcover-progress.ts'

const book = (id: string, overrides: Partial<Book> = {}): Book =>
  ({
    id,
    title: id,
    authors: [],
    coverUrl: null,
    publishedYear: null,
    pageCount: 400,
    description: null,
    isbn: '9780441013593',
    shelf: 'reading',
    rating: null,
    addedAt: 0,
    updatedAt: 0,
    startedAt: 0,
    finishedAt: null,
    currentPage: 100,
    notes: null,
    pastReads: [],
    ...overrides,
  }) as Book

const reading = (page: number, overrides: Partial<HardcoverReading> = {}): HardcoverReading => ({
  isbns: ['9780441013593'],
  page,
  pages: 400,
  ...overrides,
})

describe('planProgressUpdates', () => {
  it('moves a book forward to the page read in Hardcover', () => {
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(150)]), [{ id: 'dune', page: 150 }])
  })

  it('never moves a book backwards or rewrites the same page', () => {
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(80)]), [])
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(100)]), [])
  })

  it('starts a book without a current page', () => {
    assert.deepEqual(planProgressUpdates([book('dune', { currentPage: null })], [reading(12)]), [{ id: 'dune', page: 12 }])
  })

  it('only touches books on the reading shelf that Readium already has', () => {
    const books = [book('want', { shelf: 'want', currentPage: null }), book('read', { shelf: 'read' })]
    assert.deepEqual(planProgressUpdates(books, [reading(150)]), [])
    assert.deepEqual(planProgressUpdates([], [reading(150)]), [])
  })

  it('matches by ISBN, ignoring books without one', () => {
    const books = [book('other', { isbn: '9788497593793' }), book('none', { isbn: null })]
    assert.deepEqual(planProgressUpdates(books, [reading(150)]), [])
  })

  it('matches any edition of the Hardcover book', () => {
    const entry = reading(150, { isbns: ['9788497593793', '9780441013593'] })
    assert.deepEqual(planProgressUpdates([book('dune')], [entry]), [{ id: 'dune', page: 150 }])
  })

  it('scales the page when the editions have different lengths', () => {
    assert.deepEqual(planProgressUpdates([book('dune', { pageCount: 600 })], [reading(200, { pages: 400 })]), [
      { id: 'dune', page: 300 },
    ])
  })

  it('uses the page as is when either length is unknown, never past the last page', () => {
    assert.deepEqual(planProgressUpdates([book('dune', { pageCount: null })], [reading(150, { pages: null })]), [
      { id: 'dune', page: 150 },
    ])
    assert.deepEqual(planProgressUpdates([book('dune', { pageCount: 300 })], [reading(350, { pages: null })]), [
      { id: 'dune', page: 300 },
    ])
  })

  it('ignores empty progress and keeps the furthest of several reads', () => {
    assert.deepEqual(planProgressUpdates([book('dune', { currentPage: null })], [reading(0)]), [])
    assert.deepEqual(planProgressUpdates([book('dune')], [reading(150), reading(220)]), [{ id: 'dune', page: 220 }])
  })
})
