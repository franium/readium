import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book, BookInfo } from '../library/book.ts'
import { enrichBooks, lookupQuery, needsDetails, pickMatch, withMissingDetails } from './enrich.ts'

const imported: Book = {
  id: 'gr:1',
  title: 'Dune (Dune, #1)',
  authors: ['Frank Herbert'],
  coverUrl: null,
  publishedYear: 1965,
  pageCount: null,
  description: null,
  shelf: 'read',
  rating: 5,
  addedAt: 100,
  startedAt: null,
  finishedAt: 200,
  currentPage: null,
  notes: 'Mi favorito',
  updatedAt: 200,
  pastReads: [],
  isbn: null,
}

const found: BookInfo = {
  id: 'g:abc',
  title: 'Dune',
  authors: ['Frank Herbert'],
  coverUrl: 'https://books.google.com/cover.jpg',
  publishedYear: 1990,
  pageCount: 604,
  description: 'Arrakis.',
}

describe('withMissingDetails', () => {
  it('fills only the empty catalogue fields and keeps the reader data and timestamps', () => {
    const book = withMissingDetails(imported, found)
    assert.equal(book.coverUrl, found.coverUrl)
    assert.equal(book.description, 'Arrakis.')
    assert.equal(book.pageCount, 604)
    assert.equal(book.publishedYear, 1965)
    assert.equal(book.id, 'gr:1')
    assert.equal(book.title, imported.title)
    assert.equal(book.rating, 5)
    assert.equal(book.notes, 'Mi favorito')
    assert.equal(book.updatedAt, 200)
  })

  it('returns the same book when nothing is missing', () => {
    const complete = { ...imported, coverUrl: 'x', pageCount: 10, description: 'd' }
    assert.equal(withMissingDetails(complete, found), complete)
  })
})

describe('needsDetails', () => {
  it('is true for books without a description or cover', () => {
    assert.equal(needsDetails(imported), true)
    assert.equal(needsDetails({ ...imported, description: 'd', coverUrl: 'c' }), false)
  })
})

describe('lookupQuery', () => {
  it('searches by the title without the Goodreads series suffix plus the first author', () => {
    assert.equal(lookupQuery(imported), 'Dune Frank Herbert')
  })
})

describe('pickMatch', () => {
  it('picks the result with the same title and author, ignoring case, accents and series', () => {
    const other = { ...found, id: 'g:x', title: 'Dune Messiah' }
    assert.equal(pickMatch(imported, [other, found])?.id, 'g:abc')
    const accented = { ...imported, title: 'Cien años de soledad', authors: ['Gabriel García Márquez'] }
    const result = { ...found, title: 'Cien Anos De Soledad', authors: ['Gabriel Garcia Marquez'] }
    assert.equal(pickMatch(accented, [result])?.id, 'g:abc')
  })

  it('returns undefined when no result matches title and author', () => {
    assert.equal(pickMatch(imported, [{ ...found, authors: ['Someone Else'] }]), undefined)
    assert.equal(pickMatch(imported, [{ ...found, title: 'Dunes of Mars' }]), undefined)
  })
})

describe('enrichBooks', () => {
  it('looks up books that need details, applies matches and keeps going after a failure', async () => {
    const queries: string[] = []
    const applied: [string, string][] = []
    const failing = { ...imported, id: 'gr:2', title: 'Broken' }
    const complete = { ...imported, id: 'gr:3', description: 'd', coverUrl: 'c' }
    const filled = await enrichBooks([failing, complete, imported], {
      search: async (query) => {
        queries.push(query)
        if (query.includes('Broken')) throw new Error('429')
        return [found]
      },
      apply: (id, info) => {
        applied.push([id, info.id])
        return true
      },
      delayMs: 0,
    })
    assert.equal(filled, 1)
    assert.deepEqual(queries, ['Broken Frank Herbert', 'Dune Frank Herbert'])
    assert.deepEqual(applied, [['gr:1', 'g:abc']])
  })
})

describe('covers the search does not have', () => {
  const run = async (match: BookInfo[], findCover: () => Promise<string | null>) => {
    const applied: BookInfo[] = []
    await enrichBooks([imported], {
      search: async () => match,
      findCover,
      apply: (_id, info) => applied.push(info) > 0,
      delayMs: 0,
    })
    return applied
  }
  it('looks elsewhere when the match has no cover, or when there is no match', async () => {
    const [withMatch] = await run([{ ...found, coverUrl: null }], async () => 'ol.jpg')
    assert.equal(withMatch?.coverUrl, 'ol.jpg')
    assert.equal(withMatch?.description, found.description)
    assert.equal((await run([], async () => 'ol.jpg'))[0]?.coverUrl, 'ol.jpg')
  })
  it('does not look when the match already has one', async () => {
    const [info] = await run([found], async () => assert.fail('looked up'))
    assert.equal(info?.coverUrl, found.coverUrl)
  })
})
