import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book } from '../library/book.ts'
import { BackupError, backupFileName, parseBackup, serializeBackup } from './backup.ts'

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
}

const NOW = new Date(2026, 11, 4, 12).getTime()

describe('backup', () => {
  it('round-trips every book field', () => {
    assert.deepEqual(parseBackup(serializeBackup([book], NOW)), [book])
  })

  it('writes a versioned, identifiable document', () => {
    const doc = JSON.parse(serializeBackup([book], NOW))
    assert.equal(doc.format, 'readium-backup')
    assert.equal(doc.version, 1)
    assert.equal(doc.exportedAt, NOW)
  })

  it('names the file with the local date', () => {
    assert.equal(backupFileName(NOW), 'readium-2026-12-04.json')
  })

  it('drops unknown fields from books', () => {
    const doc = JSON.parse(serializeBackup([book], NOW))
    doc.books[0].extra = 'x'
    assert.deepEqual(parseBackup(JSON.stringify(doc)), [book])
  })

  it('rejects invalid JSON, other formats and newer versions', () => {
    assert.throws(() => parseBackup('{oops'), BackupError)
    assert.throws(() => parseBackup(JSON.stringify({ format: 'other', version: 1, books: [] })), BackupError)
    assert.throws(() => parseBackup(JSON.stringify({ format: 'readium-backup', version: 2, books: [] })), BackupError)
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
    const { currentPage: _page, notes: _notes, ...old } = book
    const text = JSON.stringify({ format: 'readium-backup', version: 1, exportedAt: NOW, books: [old] })
    assert.deepEqual(parseBackup(text), [{ ...book, currentPage: null, notes: null }])
  })

  it('round-trips the current page of a book being read', () => {
    const reading: Book = { ...book, shelf: 'reading', finishedAt: null, currentPage: 120 }
    assert.deepEqual(parseBackup(serializeBackup([reading], NOW)), [reading])
  })

  it('rejects an invalid current page or notes', () => {
    for (const bad of [{ currentPage: -1 }, { currentPage: 1.5 }, { currentPage: '3' }, { notes: 42 }]) {
      const text = JSON.stringify({ format: 'readium-backup', version: 1, exportedAt: NOW, books: [{ ...book, ...bad }] })
      assert.throws(() => parseBackup(text), BackupError)
    }
  })
})
