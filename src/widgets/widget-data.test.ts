import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book, type Shelf } from '../library/book.ts'
import { widgetData, widgetMarks } from './widget-data.ts'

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
    assert.equal(data.days, '2026-12-15,2026-12-16')
  })
  it('falls back to the next one, and to an invitation', () => {
    const next = widgetData([book('w', 'want')], [], now)
    assert.deepEqual([next.eyebrow, next.noteUrl, next.progress, next.days], ['Tu próxima lectura', '', -1, ''])
    assert.equal(widgetData([], [], now).url, 'readium://search')
  })
  it('keeps two weeks of days, and how long the streak was before them', () => {
    const day = (ago: number) => `2026-${ago < 17 ? `12-${String(17 - ago).padStart(2, '0')}` : `11-${47 - ago}`}`
    const run = Array.from({ length: 20 }, (_, ago) => day(ago)).reverse()
    const data = widgetData([], ['2026-10-01', ...run, '2026-12-18'], now)
    assert.deepEqual([data.since, data.days.split(',').length, data.before], ['2026-12-04', 14, 6])
    assert.ok(data.days.startsWith('2026-12-04,') && data.days.endsWith(',2026-12-17'))
  })
  it('reads what was pressed on the widget', () => {
    assert.deepEqual(widgetMarks('2026-12-17:1,2026-12-16:0'), [['2026-12-17', true], ['2026-12-16', false]])
    assert.deepEqual([widgetMarks(''), widgetMarks(undefined), widgetMarks('nada')], [[], [], []])
  })
  it('carries the yearly goal', () => {
    const read = book('r', 'read', { finishedAt: now - 1000 })
    const audio = book('a', 'reading', { format: 'audio', duration: 600, listened: 300 })
    const data = widgetData([read, audio], [], now, 30)
    assert.deepEqual([data.goal, data.goalYear, data.progress], ['1/30 en 2026', 2026, 0.5])
    assert.equal(widgetData([read], [], now).goal, '')
  })
})
