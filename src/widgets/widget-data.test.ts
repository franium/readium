import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type Shelf } from '../library/book.ts'
import { widgetData } from './widget-data.ts'

const now = new Date(2026, 11, 17, 12).getTime()
const book = (id: string, shelf: Shelf, extra: Partial<Book> = {}): Book => ({
  ...newBook({ id, title: id, authors: ['A'], coverUrl: null, publishedYear: null, pageCount: 300, description: null }, shelf, 1),
  ...extra,
})

describe('widgetData', () => {
  it('shows the book being read, with its page', () => {
    const data = widgetData([book('w', 'want'), book('ol:1', 'reading', { currentPage: 120 })], ['2026-12-15', '2026-12-16'], now)
    assert.equal(data.title, 'ol:1')
    assert.equal(data.progress, 0.4)
    assert.equal(data.pages, '120 / 300 pág. · 40 %')
    assert.equal(data.noteUrl, 'readium://book/ol%3A1?note=1')
    assert.deepEqual([data.streak, data.lastDay], [2, '2026-12-16'])
  })
  it('falls back to the next one, and to an invitation', () => {
    const next = widgetData([book('w', 'want')], [], now)
    assert.deepEqual([next.eyebrow, next.noteUrl, next.progress, next.streak], ['Tu próxima lectura', '', -1, 0])
    assert.equal(widgetData([], [], now).url, 'readium://search')
  })
  it('offers to mark today as read, with a book or without one', () => {
    for (const books of [[book('a', 'reading')], [book('w', 'want')], []]) assert.equal(widgetData(books, [], now).readUrl, 'readium://read-today')
  })
  it('carries the yearly goal', () => {
    const read = book('r', 'read', { finishedAt: now - 1000 })
    const audio = book('a', 'reading', { format: 'audio', duration: 600, listened: 300 })
    const data = widgetData([read, audio], [], now, 30)
    assert.deepEqual([data.goal, data.goalYear, data.progress], ['1/30 en 2026', 2026, 0.5])
    assert.equal(widgetData([read], [], now).goal, '')
  })
})
