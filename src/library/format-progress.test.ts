import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatDuration,
  moveToShelf,
  newBook,
  pageCounter,
  progressLine,
  readingProgress,
  setCurrentPage,
  setFormat,
  setListened,
  setLoan,
  setWanted,
  type Book,
} from './book.ts'

const book = (shelf: Book['shelf'], pageCount: number | null = 300): Book =>
  newBook({ id: 'a', title: 'A', authors: [], coverUrl: null, publishedYear: null, pageCount, description: null }, shelf, 1)

describe('wish list', () => {
  it('has no copy: no format and nobody holding it', () => {
    const lent = setLoan(setFormat(book('want'), 'paper', 2), 'Elena', 3)
    const wanted = setWanted(lent, true, 4)
    assert.equal(wanted.wanted, true)
    assert.equal(wanted.format, undefined)
    assert.equal(wanted.lentTo, undefined)
    assert.equal(setWanted(wanted, false, 5).wanted, undefined)
  })
  it('ends with a format, or once reading it', () => {
    const wanted = setWanted(book('want'), true, 2)
    assert.equal(setFormat(wanted, 'ebook', 3).wanted, undefined)
    assert.equal(moveToShelf(wanted, 'reading', 3).wanted, undefined)
    assert.equal(moveToShelf(wanted, 'dropped', 3).wanted, true)
  })
})

describe('progress by format', () => {
  it('shows an ebook as a share, still kept as a page', () => {
    const ebook = setCurrentPage(setFormat(book('reading'), 'ebook', 2), 135, 3)
    assert.equal(progressLine(ebook), '45 % leído')
    assert.equal(pageCounter(ebook), '45 % leído')
  })
  it('keeps the page without a page count, even for an ebook', () => {
    const ebook = setCurrentPage(setFormat(book('reading', null), 'ebook', 2), 40, 3)
    assert.equal(progressLine(ebook), 'Página 40')
  })
  it('times an audiobook and moves the page in proportion', () => {
    const audio = setListened(setFormat(book('reading'), 'audio', 2), 200, 600, 3)
    assert.equal(audio.currentPage, 100)
    assert.equal(audio.pageLog?.length, 1)
    assert.equal(readingProgress(audio), 1 / 3)
    assert.equal(progressLine(audio), '3 h 20 min de 10 h')
    assert.equal(pageCounter(audio), '3 h 20 min de 10 h · 33 %')
  })
  it('times an audiobook with no page count without a page', () => {
    const audio = setListened(setFormat(book('reading', null), 'audio', 2), 45, 90, 3)
    assert.equal(audio.currentPage, null)
    assert.equal(readingProgress(audio), 0.5)
  })
  it('refuses a time past the end, and forgets it when the copy is not an audiobook', () => {
    const audio = setFormat(book('reading'), 'audio', 2)
    assert.throws(() => setListened(audio, 700, 600, 3), RangeError)
    const timed = setListened(audio, 100, 600, 3)
    assert.equal(setFormat(timed, 'paper', 4).listened, undefined)
    assert.equal(moveToShelf(moveToShelf(timed, 'read', 5), 'reading', 6).listened, undefined)
  })
  it('writes lengths of time', () => {
    assert.deepEqual([45, 60, 200].map(formatDuration), ['45 min', '1 h', '3 h 20 min'])
  })
})
