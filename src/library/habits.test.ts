import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { moveToShelf, newBook, setCurrentPage, type Book } from './book.ts'
import { habitProgress, isHabitGoal, pagesToday } from './habits.ts'

const NOW = new Date(2026, 11, 30, 21).getTime()
const ago = (days: number) => new Date(2026, 11, 30 - days, 20).getTime()
const book = (addedAgo: number): Book =>
  newBook({ id: 'a', title: 'A', authors: [], coverUrl: null, publishedYear: null, pageCount: 200, description: null }, 'reading', ago(addedAgo))

describe('pagesToday', () => {
  it('adds up what was noted today, even after days without a note', () => {
    const late = setCurrentPage(setCurrentPage(book(9), 40, ago(6)), 65, ago(0))
    assert.equal(pagesToday([late, setCurrentPage(book(3), 10, ago(0))], NOW), 35)
    assert.equal(pagesToday([setCurrentPage(book(3), 10, ago(1))], NOW), 0)
  })
  it('does not take a book added half read for pages of today', () => {
    assert.equal(pagesToday([setCurrentPage(book(0), 150, ago(0))], NOW), 0)
  })
  it('counts the last pages of a book finished today, and none of one only put on Leídos', () => {
    const open = setCurrentPage(book(5), 180, ago(1))
    assert.equal(pagesToday([moveToShelf(open, 'read', ago(0))], NOW), 20)
    assert.equal(pagesToday([moveToShelf(book(5), 'read', ago(0))], NOW), 0)
  })
})

describe('habitProgress', () => {
  it('says how far a goal is, and when it is met', () => {
    assert.deepEqual(habitProgress('pages', 20, 5), { title: '20 páginas al día', state: '5 de 20 hoy', value: 0.25, met: false })
    assert.equal(habitProgress('pages', 20, 24).state, 'Hecho por hoy: 24 páginas')
    assert.deepEqual(habitProgress('streak', 30, 12), { title: 'Racha de 30 días', state: 'Llevas 12 de 30 días', value: 0.4, met: false })
    assert.deepEqual([habitProgress('streak', 30, 0).state, habitProgress('streak', 30, 31).state], ['Empieza hoy', '¡Conseguida! Llevas 31 días'])
  })
  it('takes whole numbers within reason', () => {
    assert.deepEqual([1, 2, 1000, 1001, 2.5].map((n) => isHabitGoal('streak', n)), [false, true, true, false, false])
    assert.ok(isHabitGoal('pages', 1))
  })
})
