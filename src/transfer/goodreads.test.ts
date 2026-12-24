import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { moveToShelf, newBook, setNotes, type Book, type BookInfo } from '../library/book.ts'
import { parseCsv } from './csv.ts'
import { GoodreadsImportError, overLibrary, parseGoodreadsExport, withoutKnownBooks } from './goodreads.ts'

const HEADER =
  'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies'

function row(fields: Partial<Record<string, string>>): string {
  const defaults: Record<string, string> = {
    'Book Id': '1',
    Title: 'Dune',
    Author: 'Frank Herbert',
    'Author l-f': 'Herbert, Frank',
    'Additional Authors': '',
    ISBN: '="0441013597"',
    ISBN13: '="9780441013593"',
    'My Rating': '5',
    'Average Rating': '4.27',
    Publisher: 'Ace',
    Binding: 'Paperback',
    'Number of Pages': '896',
    'Year Published': '2005',
    'Original Publication Year': '1965',
    'Date Read': '2024/03/10',
    'Date Added': '2024/01/02',
    Bookshelves: '',
    'Bookshelves with positions': '',
    'Exclusive Shelf': 'read',
    'My Review': '',
    Spoiler: '',
    'Private Notes': '',
    'Read Count': '1',
    'Owned Copies': '0',
  }
  return HEADER.split(',')
    .map((column) => {
      const value = fields[column] ?? defaults[column] ?? ''
      return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
    })
    .join(',')
}

const NOON = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()

describe('parseCsv', () => {
  it('handles quoted commas, escaped quotes, newlines inside quotes, CRLF and a BOM', () => {
    const text = '﻿a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n'
    assert.deepEqual(parseCsv(text), [
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'line1\nline2'],
    ])
  })

  it('ignores blank lines', () => {
    assert.deepEqual(parseCsv('a\n\nb\n'), [['a'], ['b']])
  })
})

describe('parseGoodreadsExport', () => {
  it('maps a read book with rating, dates, pages, original year and ISBN cover', () => {
    const { books, skipped } = parseGoodreadsExport([HEADER, row({})].join('\n'))
    assert.equal(skipped, 0)
    assert.deepEqual(books[0], {
      id: 'gr:1',
      title: 'Dune',
      authors: ['Frank Herbert'],
      coverUrl: 'https://covers.openlibrary.org/b/isbn/9780441013593-M.jpg?default=false',
      publishedYear: 1965,
      pageCount: 896,
      description: null,
      shelf: 'read',
      rating: 5,
      addedAt: NOON(2024, 1, 2),
      startedAt: null,
      finishedAt: NOON(2024, 3, 10),
      currentPage: null,
      notes: null,
      pastReads: [],
      isbn: '9780441013593',
      updatedAt: NOON(2024, 3, 10),
    })
  })

  it('maps currently-reading and to-read shelves, and 0 stars as unrated', () => {
    const csv = [
      HEADER,
      row({ 'Book Id': '2', 'Exclusive Shelf': 'currently-reading', 'My Rating': '0', 'Date Read': '' }),
      row({ 'Book Id': '3', 'Exclusive Shelf': 'to-read', 'My Rating': '0', 'Date Read': '' }),
    ].join('\n')
    const { books } = parseGoodreadsExport(csv)
    assert.equal(books[0]?.shelf, 'reading')
    assert.equal(books[0]?.rating, null)
    assert.equal(books[0]?.finishedAt, null)
    assert.equal(books[1]?.shelf, 'want')
    assert.equal(books[1]?.updatedAt, NOON(2024, 1, 2))
  })

  it('joins additional authors and tolerates missing ISBN, pages and years', () => {
    const csv = [
      HEADER,
      row({
        'Additional Authors': 'Brian Herbert, Kevin J. Anderson',
        ISBN: '=""',
        ISBN13: '=""',
        'Number of Pages': '',
        'Year Published': '',
        'Original Publication Year': '',
      }),
    ].join('\n')
    const book = parseGoodreadsExport(csv).books[0]
    assert.deepEqual(book?.authors, ['Frank Herbert', 'Brian Herbert', 'Kevin J. Anderson'])
    assert.equal(book?.coverUrl, null)
    assert.equal(book?.pageCount, null)
    assert.equal(book?.publishedYear, null)
  })

  it('skips books on custom exclusive shelves and rows without title', () => {
    const csv = [HEADER, row({ 'Exclusive Shelf': 'did-not-finish' }), row({ 'Book Id': '9', Title: '' })].join('\n')
    const { books, skipped } = parseGoodreadsExport(csv)
    assert.equal(books.length, 0)
    assert.equal(skipped, 2)
  })

  it('skips repeated Book Id rows', () => {
    const { books, skipped } = parseGoodreadsExport([HEADER, row({}), row({})].join('\n'))
    assert.equal(books.length, 1)
    assert.equal(skipped, 1)
  })

  it('rejects files that are not a Goodreads export', () => {
    assert.throws(() => parseGoodreadsExport('name,age\nAna,3'), GoodreadsImportError)
    assert.throws(() => parseGoodreadsExport(''), GoodreadsImportError)
  })
})

describe('withoutKnownBooks', () => {
  const info: BookInfo = {
    id: 'google-1',
    title: 'Dune',
    authors: ['Frank Herbert'],
    coverUrl: null,
    publishedYear: null,
    pageCount: null,
    description: null,
  }

  it('drops imported books that match a library book by title and first author, ignoring case and accents', () => {
    const existing = [newBook({ ...info, title: 'DÚNE' }, 'want', 1)]
    const { books } = parseGoodreadsExport([HEADER, row({}), row({ 'Book Id': '2', Title: 'Emma', Author: 'Jane Austen' })].join('\n'))
    assert.deepEqual(withoutKnownBooks(books, existing).map((b) => b.id), ['gr:2'])
  })

  it('drops imported books with the ISBN of a library book even when the title differs', () => {
    const existing = [newBook({ ...info, title: 'Dune: edición especial', isbn: '9780441013593' }, 'read', 1)]
    const { books } = parseGoodreadsExport([HEADER, row({})].join('\n'))
    assert.equal(withoutKnownBooks(books, existing).length, 0)
  })

  it('keeps imported books whose id is already in the library (re-import updates them)', () => {
    const { books } = parseGoodreadsExport([HEADER, row({})].join('\n'))
    const existing = [{ ...books[0]!, rating: 2 }]
    assert.equal(withoutKnownBooks(books, existing).length, 1)
  })
})

describe('overLibrary', () => {
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()
  const imported = (fields: Partial<Record<string, string>>) => parseGoodreadsExport([HEADER, row(fields)].join('\n')).books
  const over = (fields: Partial<Record<string, string>>, current: Book) => overLibrary(imported(fields), [current])[0]!

  it('finishes a book being read here without losing its notes, start, page or synopsis', () => {
    const [first] = imported({ 'Exclusive Shelf': 'currently-reading', 'Date Read': '', 'My Rating': '0' })
    const here = setNotes({ ...first!, startedAt: day(2024, 2, 1), currentPage: 300, description: 'Arrakis.' }, 'Mi reseña', day(2024, 3, 1))
    const book = over({}, here)
    assert.deepEqual([book.shelf, book.rating, book.finishedAt], ['read', 5, day(2024, 3, 10)])
    assert.deepEqual([book.notes, book.startedAt, book.currentPage, book.description], ['Mi reseña', day(2024, 2, 1), 300, 'Arrakis.'])
    assert.deepEqual(book.pastReads, [])
  })

  it('keeps the earlier reading when Goodreads has a later one', () => {
    const here = setNotes({ ...imported({})[0]!, startedAt: day(2024, 2, 1) }, 'Nota', day(2024, 5, 1))
    const book = over({ 'Date Read': '2026/01/05' }, here)
    assert.deepEqual([book.finishedAt, book.startedAt], [day(2026, 1, 5), null])
    assert.deepEqual(book.pastReads, [{ startedAt: day(2024, 2, 1), finishedAt: day(2024, 3, 10) }])
  })

  it('takes a corrected date as a correction, and keeps the rating here when Goodreads has none', () => {
    const book = over({ 'Date Read': '2024/04/01', 'My Rating': '0' }, { ...imported({})[0]!, rating: 4.5 })
    assert.deepEqual([book.finishedAt, book.rating, book.pastReads.length], [day(2024, 4, 1), 4.5, 0])
  })

  it('does not invent dates for a book read without one', () => {
    const here = moveToShelf(newBook({ ...imported({})[0]! }, 'want', 1), 'reading', 2)
    assert.equal(over({ 'Date Read': '' }, here).finishedAt, null)
  })
})
