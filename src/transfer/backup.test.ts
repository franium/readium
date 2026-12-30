import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { newBook, type Book } from '../library/book.ts'
import { BackupError, backupFileName, backupReminderDue, parseBackup, serializeBackup } from './backup.ts'

const book: Book = {
  id: 'v1',
  title: 'Dune',
  authors: ['Frank Herbert'],
  coverUrl: 'https://example.com/c.jpg',
  publishedYear: 1965,
  pageCount: 600,
  description: null,
  shelf: 'read',
  rating: 4,
  addedAt: 1,
  updatedAt: 3,
  startedAt: 2,
  finishedAt: 3,
  currentPage: null,
  notes: 'Gran final',
  pastReads: [],
  isbn: null,
}

const NOW = new Date(2026, 11, 4, 12).getTime()

describe('backup', () => {
  it('round-trips every book field', () => {
    assert.deepEqual(parseBackup(serializeBackup([book], NOW)).books, [book])
  })

  it('writes a versioned, identifiable document', () => {
    const doc = JSON.parse(serializeBackup([book], NOW))
    assert.equal(doc.format, 'readium-backup')
    assert.equal(doc.version, 2)
    assert.equal(doc.exportedAt, NOW)
  })

  it('names the file with the local date', () => {
    assert.equal(backupFileName(NOW), 'readium-2026-12-04.json')
  })

  it('drops unknown fields from books', () => {
    const doc = JSON.parse(serializeBackup([book], NOW))
    doc.books[0].extra = 'x'
    assert.deepEqual(parseBackup(JSON.stringify(doc)).books, [book])
  })

  it('rejects invalid JSON, other formats and newer versions', () => {
    assert.throws(() => parseBackup('{oops'), BackupError)
    assert.throws(() => parseBackup(JSON.stringify({ format: 'other', version: 1, books: [] })), BackupError)
    assert.throws(() => parseBackup(JSON.stringify({ format: 'readium-backup', version: 3, books: [] })), BackupError)
    assert.throws(() => parseBackup(JSON.stringify({ format: 'readium-backup', version: 1 })), BackupError)
  })

  it('rejects the whole file when any book is invalid', () => {
    for (const bad of [
      { ...book, shelf: 'lost' },
      { ...book, rating: 9 },
      { ...book, authors: 'Frank' },
      { ...book, id: '' },
      { ...book, updatedAt: 'yesterday' },
      { ...book, finishedAt: undefined },
    ]) {
      const text = JSON.stringify({ format: 'readium-backup', version: 1, exportedAt: NOW, books: [book, bad] })
      assert.throws(() => parseBackup(text), BackupError, JSON.stringify(bad))
    }
  })
})

describe('backup compatibility', () => {
  it('restores backups exported before progress and notes existed', () => {
    const { currentPage: _page, notes: _notes, pastReads: _past, isbn: _isbn, ...old } = book
    const text = JSON.stringify({ format: 'readium-backup', version: 1, exportedAt: NOW, books: [old] })
    assert.deepEqual(parseBackup(text), { books: [{ ...book, currentPage: null, notes: null }], goals: {} })
  })

  it('round-trips the current page of a book being read', () => {
    const reading: Book = { ...book, shelf: 'reading', finishedAt: null, currentPage: 120 }
    assert.deepEqual(parseBackup(serializeBackup([reading], NOW)).books, [reading])
  })

  it('rejects an invalid current page or notes', () => {
    for (const bad of [{ currentPage: -1 }, { currentPage: 1.5 }, { currentPage: '3' }, { notes: 42 }]) {
      const text = JSON.stringify({ format: 'readium-backup', version: 1, exportedAt: NOW, books: [{ ...book, ...bad }] })
      assert.throws(() => parseBackup(text), BackupError)
    }
  })
})

describe('backup v2', () => {
  it('round-trips yearly goals, past readings and ISBN', () => {
    const reread: Book = { ...book, isbn: '9780441013593', pastReads: [{ startedAt: null, finishedAt: 1 }] }
    const parsed = parseBackup(serializeBackup([reread], NOW, { '2025': 12, '2026': 24 }))
    assert.deepEqual(parsed, { books: [reread], goals: { '2025': 12, '2026': 24 }, complete: true })
  })

  it('rejects invalid goals, past readings or ISBN', () => {
    const doc = (extra: object, bookExtra: object = {}) =>
      JSON.stringify({ format: 'readium-backup', version: 2, exportedAt: NOW, books: [{ ...book, ...bookExtra }], ...extra })
    assert.throws(() => parseBackup(doc({ goals: { '2026': 0 } })), BackupError)
    assert.throws(() => parseBackup(doc({ goals: { year: 3 } })), BackupError)
    assert.throws(() => parseBackup(doc({ goals: [] })), BackupError)
    assert.throws(() => parseBackup(doc({}, { pastReads: [{ startedAt: null }] })), BackupError)
    assert.throws(() => parseBackup(doc({}, { isbn: '123' })), BackupError)
  })
})

describe('backup of books finished in a year, day unknown', () => {
  it('round-trips the mark on the book and its past readings', () => {
    const marked: Book = {
      ...book,
      finishedYearOnly: true,
      pastReads: [{ startedAt: null, finishedAt: 1, finishedYearOnly: true }],
    }
    assert.deepEqual(parseBackup(serializeBackup([marked], NOW)).books, [marked])
  })

  it('rejects an invalid mark', () => {
    const doc = (extra: object) =>
      JSON.stringify({ format: 'readium-backup', version: 2, exportedAt: NOW, books: [{ ...book, ...extra }] })
    assert.throws(() => parseBackup(doc({ finishedYearOnly: 'yes' })), BackupError)
    assert.throws(() => parseBackup(doc({ pastReads: [{ startedAt: null, finishedAt: 1, finishedYearOnly: 1 }] })), BackupError)
  })
})

describe('backup reminder', () => {
  const DAY = 24 * 60 * 60 * 1000
  it('asks for a copy once the library has 10 books and there was none in 60 days', () => {
    assert.equal(backupReminderDue(9, null, null, NOW), false)
    assert.equal(backupReminderDue(10, null, null, NOW), true)
    assert.equal(backupReminderDue(10, NOW - 30 * DAY, null, NOW), false)
    assert.equal(backupReminderDue(10, NOW - 61 * DAY, null, NOW), true)
  })
  it('stays quiet for 60 days after "Ahora no"', () => {
    assert.equal(backupReminderDue(10, null, NOW - 10 * DAY, NOW), false)
  })
})

describe('collections and profile in backups', () => {
  const collection = { id: 'c1', name: 'Verano', bookIds: ['a', 'b'], createdAt: 1, updatedAt: 2 }
  const profile = { name: 'Ana', photo: 'aGVsbG8=' }

  it('round-trips them', () => {
    const parsed = parseBackup(serializeBackup([], 5, {}, { collections: [collection], profile }))
    assert.deepEqual(parsed, { books: [], goals: {}, complete: true, collections: [collection], profile })
  })

  it('drops unknown fields and accepts a profile with only a name', () => {
    const text = JSON.stringify({
      format: 'readium-backup',
      version: 2,
      books: [],
      collections: [{ ...collection, extra: 1 }],
      profile: { name: 'Ana', extra: 1 },
    })
    assert.deepEqual(parseBackup(text), { books: [], goals: {}, collections: [collection], profile: { name: 'Ana' } })
  })

  it('rejects invalid collections and profiles', () => {
    const doc = (extra: object) => JSON.stringify({ format: 'readium-backup', version: 2, books: [], ...extra })
    for (const extra of [
      { collections: {} },
      { collections: [{ ...collection, id: '' }] },
      { collections: [{ ...collection, name: ' ' }] },
      { collections: [{ ...collection, bookIds: [1] }] },
      { collections: [{ ...collection, updatedAt: 'x' }] },
      { profile: [] },
      { profile: { name: 3 } },
      { profile: { photo: 'https://example.com/a.jpg' } },
    ]) {
      assert.throws(() => parseBackup(doc(extra)), BackupError, JSON.stringify(extra))
    }
  })
})

describe('series, topics and unfinished books in backups', () => {
  const info = { id: 'a', title: 'A', authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }
  const full: Book = {
    ...newBook(info, 'dropped', 5),
    droppedAt: 6,
    series: { name: 'Saga', position: 1.5, key: 'K' },
    topics: ['fantasy'],
    catalogVersion: 1,
  }
  it('round-trips them, and the reader\'s "none" too', () => {
    const none: Book = { ...newBook({ ...info, id: 'b' }, 'want', 5), series: null, topics: [] }
    assert.deepEqual(parseBackup(serializeBackup([full, none], 5)).books, [full, none])
  })
  it('drops topics it does not know, and rejects broken values', () => {
    const withBook = (extra: object) => JSON.stringify({ format: 'readium-backup', version: 2, books: [{ ...full, ...extra }] })
    assert.deepEqual(parseBackup(withBook({ topics: ['fantasy', 'from-the-future'] })).books[0]?.topics, ['fantasy'])
    for (const extra of [{ series: 'x' }, { series: { name: '', position: 1 } }, { series: { name: 'x', position: 'y' } }, { topics: 'x' }, { droppedAt: 'x' }]) {
      assert.throws(() => parseBackup(withBook(extra)), BackupError, JSON.stringify(extra))
    }
  })
  it('keeps the pages read each day, and rejects a broken log', () => {
    const pageLog = [{ at: 2, from: 0, to: 40 }]
    assert.deepEqual(parseBackup(serializeBackup([{ ...book, pageLog }], NOW)).books[0]?.pageLog, pageLog)
    for (const broken of ['x', [{ at: 2 }], [null]]) {
      const text = JSON.stringify({ format: 'readium-backup', version: 2, books: [{ ...book, pageLog: broken }] })
      assert.throws(() => parseBackup(text), BackupError)
    }
  })
  it('keeps the quotes, and rejects broken ones', () => {
    const quotes = [{ id: 'q1', text: 'El miedo mata la mente.', page: 12 }, { id: 'q2', text: 'Otra', page: null }]
    assert.deepEqual(parseBackup(serializeBackup([{ ...book, quotes }], NOW)).books[0]?.quotes, quotes)
    for (const broken of ['x', [{ id: 'q1' }], [null], [{ id: '', text: 'x', page: null }]]) {
      const text = JSON.stringify({ format: 'readium-backup', version: 2, books: [{ ...book, quotes: broken }] })
      assert.throws(() => parseBackup(text), BackupError)
    }
  })
})

describe('days read in backups', () => {
  it('round-trips them, and rejects broken ones', () => {
    const readDays = ['2026-12-16', '2026-12-17']
    assert.deepEqual(parseBackup(serializeBackup([], NOW, {}, { readDays })).readDays, readDays)
    for (const broken of ['x', [3], ['17/12/2026']]) {
      const text = JSON.stringify({ format: 'readium-backup', version: 2, books: [], readDays: broken })
      assert.throws(() => parseBackup(text), BackupError)
    }
  })
})

describe('everything the reader owns', () => {
  /** Every field a book can have: a new one fails to compile here until the backup knows it. */
  const full: Required<Book> = {
    ...book,
    coverUrl: 'data:image/jpeg;base64,AAAA',
    description: 'Arena.',
    isbn: '9788497593793',
    shelf: 'dropped',
    finishedAt: null,
    finishedYearOnly: true,
    currentPage: 120,
    notes: 'Mis notas',
    pastReads: [{ startedAt: 1, finishedAt: 2, finishedYearOnly: true }],
    pageLog: [{ at: 2, from: 0, to: 120 }],
    sessions: [{ at: 2, minutes: 40, from: 90, to: 120 }],
    droppedAt: 4,
    series: { name: 'Dune', position: 1, key: 'OL1L' },
    topics: ['scifi'],
    catalogVersion: 1,
    quotes: [{ id: 'q1', text: 'El miedo mata la mente.', page: 12 }],
    cards: {
      kinds: [{ id: 'k1', name: 'Colores', shape: 'clover', tiles: true }],
      cards: [{ id: 'c1', kind: 'k1', name: 'Rojo', color: '#E5483A' }, { id: 'c2', kind: 'person', name: 'Darrow', first: { unit: 'page', number: 9 } }],
      notes: [{ id: 'n1', text: 'Es un @Rojo', page: 12, card: 'c2' }, { id: 'n2', text: 'Suelta', page: null, card: null }],
    },
    nextUp: 5,
    format: 'ebook',
    wanted: true,
    masterpiece: true,
    duration: 600,
    listened: 200,
  }
  it('keeps every field of a book, an edited cover, notes and quotes included', () => {
    assert.deepEqual(parseBackup(serializeBackup([full], NOW)).books, [full])
  })
  it('rejects broken cards', () => {
    const { cards } = full
    for (const broken of [
      'x',
      { ...cards, kinds: [{ id: 'k1', name: 'Colores', shape: 'square' }] },
      { ...cards, kinds: [] },
      { ...cards, cards: [] },
      { ...cards, cards: [{ id: 'c1', kind: 'k1', name: 'Rojo', color: 'red' }] },
      { ...cards, cards: [{ id: 'c2', kind: 'person', name: 'Darrow', first: { unit: 'line', number: 9 } }], notes: [] },
      { ...cards, notes: [{ id: 'n1', text: 3, page: null, card: null }] },
    ]) {
      const text = JSON.stringify({ format: 'readium-backup', version: 2, books: [{ ...book, cards: broken }] })
      assert.throws(() => parseBackup(text), BackupError, JSON.stringify(broken))
    }
  })
  it('restores a copy that still has the challenges of an older version', () => {
    const text = JSON.stringify({ format: 'readium-backup', version: 2, books: [], challenges: [{ id: 'x', kind: 'long', target: 1, year: 2026, createdAt: 1, updatedAt: 1 }] })
    assert.deepEqual(parseBackup(text), { books: [], goals: {} })
  })
  it('restores a copy that still has the loans of an older version, without them', () => {
    const text = JSON.stringify({ format: 'readium-backup', version: 2, books: [{ ...book, lentTo: { name: 'Elena', at: 6 } }] })
    assert.deepEqual(parseBackup(text).books, [book])
  })
  it('keeps goals, daily goals, collections, profile, days read and the choices made by hand', () => {
    const personal = {
      collections: [{ id: 'c1', name: 'Releer', bookIds: ['v1'], createdAt: 1, updatedAt: 2 }],
      profile: { name: 'Fran', photo: 'AAAA' },
      readDays: ['2026-12-17'],
      habits: { streak: 30, pages: 20 },
      kept: { seriesNames: ['OL1L'], covers: ['v1'] },
    }
    const backup = parseBackup(serializeBackup([full], NOW, { 2026: 30 }, personal))
    assert.deepEqual(backup, { books: [full], goals: { 2026: 30 }, complete: true, ...personal })
    assert.throws(() => parseBackup(JSON.stringify({ format: 'readium-backup', version: 2, books: [], habits: { pages: 0 } })), BackupError)
    assert.throws(() => parseBackup(JSON.stringify({ format: 'readium-backup', version: 2, books: [], kept: { covers: [3] } })), BackupError)
  })
})

describe('the copy of the emulator tests', () => {
  it('is one this version restores', () => {
    const { books } = parseBackup(readFileSync('.maestro/fixtures/readium-e2e.json', 'utf8'))
    assert.deepEqual(books.map((b) => b.title), ['Libro restaurado', 'Otro libro restaurado'])
  })
})
