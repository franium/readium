import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, setCurrentPage, type Book } from './book.ts'
import { cheersFor, cheerWords, pagesByDay, type Cheer } from './cheers.ts'
import { dayKey } from './month.ts'

const NOW = new Date(2026, 11, 28, 21).getTime()
const at = (ago: number) => new Date(2026, 11, 28 - ago, 20).getTime()
const day = (ago: number) => dayKey(at(ago))
/** The days in a row that end `ago` days ago. */
const run = (length: number, ago = 0) => Array.from({ length }, (_, i) => day(ago + i))

/** A book with these pages read on each day, the oldest first, up to today. */
function reading(...pages: number[]): Book {
  const first = pages.length - 1
  let book = newBook({ id: 'a', title: 'A', authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'reading', at(first + 1))
  let page = 0
  pages.forEach((count, i) => {
    page += count
    if (count > 0) book = setCurrentPage(book, page, at(first - i))
  })
  return book
}
const kinds = (books: Book[], days: string[] = []) => cheersFor(books, days, NOW).map((cheer) => cheer.kind)

describe('pagesByDay', () => {
  it('adds up the books of a day', () => {
    assert.deepEqual([...pagesByDay([reading(10, 20), reading(5)])], [[day(1), 10], [day(0), 25]])
  })
  it('does not take for one day what was read over several, unless the clock says so', () => {
    const late = reading(10, 0, 0, 200)
    assert.equal(pagesByDay([late]).get(day(0)), undefined)
    const timed = { ...late, sessions: [{ at: at(0), minutes: 60, from: 170, to: 210 }] }
    assert.equal(pagesByDay([timed]).get(day(0)), 40)
  })
  it('does not count a book added half read', () => {
    const book = newBook({ id: 'b', title: 'B', authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'reading', at(0))
    assert.equal(pagesByDay([setCurrentPage(book, 300, NOW)]).size, 0)
  })
})

describe('cheersFor', () => {
  it('sees a big day against what is usual, and a record against the best', () => {
    assert.deepEqual(cheersFor([reading(20, 20, 20, 20, 20, 40)], [], NOW), [{ kind: 'big-day', count: 40, usual: 20 }])
    assert.deepEqual(cheersFor([reading(20, 90, 20, 20, 20, 20, 20, 91)], [], NOW), [{ kind: 'page-record', count: 91, before: 90 }])
    assert.deepEqual(kinds([reading(20, 90, 20, 20, 20, 20, 20, 90)]), ['big-day'])
  })
  it('keeps quiet on a usual day, on few pages or without days to compare', () => {
    assert.deepEqual(kinds([reading(20, 20, 20, 20, 20, 39)]), [])
    assert.deepEqual(kinds([reading(5, 5, 5, 5, 5, 5, 5, 29)]), [])
    assert.deepEqual(kinds([reading(20, 20, 20, 200)]), [])
  })
  it('stops at the round numbers of a streak that reaches today', () => {
    const cheered = Array.from({ length: 401 }, (_, n) => n).filter((n) => kinds([], run(n)).length > 0)
    assert.deepEqual(cheered, [7, 14, 30, 50, 100, 200, 300, 365, 400])
    assert.deepEqual(kinds([], run(7, 1)), [])
  })
  it('sees the longest streak only on the day it is beaten', () => {
    const past = run(8, 40)
    assert.deepEqual(cheersFor([], [...run(9), ...past], NOW), [{ kind: 'streak-record', count: 9, before: 8 }])
    assert.deepEqual([kinds([], [...run(8), ...past]), kinds([], [...run(10), ...past]), kinds([], [...run(5), ...run(4, 40)])], [[], [], []])
  })
  it('celebrates the streak set as a goal on the day it is met, instead of its round number', () => {
    const of = (days: number, goal: number) => cheersFor([], run(days), NOW, goal).map((cheer) => cheer.kind)
    assert.deepEqual([of(10, 10), of(11, 10), of(30, 30), of(30, 40)], [['streak-goal'], [], ['streak-goal'], ['milestone']])
    assert.ok(cheerWords([{ kind: 'streak-goal', count: 10 }], NOW).body.includes('10'))
  })
  it('puts the rarest first', () => {
    assert.deepEqual(kinds([reading(20, 20, 20, 20, 20, 40)], run(7)), ['milestone', 'big-day'])
    assert.deepEqual(kinds([reading(20, 20, 20, 20, 20, 20, 20, 60)], run(7)), ['page-record', 'milestone'])
    assert.deepEqual(kinds([reading(20, 20, 20, 20, 20, 20, 20, 60)], run(100)), ['milestone', 'page-record'])
  })
})

describe('cheerWords', () => {
  it('has words for all of them, with their figures, and mentions the next one', () => {
    const cheers: Cheer[] = [
      { kind: 'big-day', count: 64, usual: 30 },
      { kind: 'page-record', count: 112, before: 98 },
      { kind: 'streak-record', count: 12, before: 11 },
    ]
    for (const cheer of cheers) {
      const seen = new Set<string>()
      for (let i = 0; i < 12; i += 1) {
        const { title, body, also } = cheerWords([cheer], at(i))
        assert.ok(body.includes(String(cheer.count)) && title !== '' && also === null)
        seen.add(title)
      }
      assert.ok(seen.size >= 4)
    }
    for (const count of [7, 14, 30, 50, 100, 200, 300, 365, 400]) assert.ok(cheerWords([{ kind: 'milestone', count }], NOW).title)
    assert.equal(cheerWords([{ kind: 'milestone', count: 7 }, cheers[0] as Cheer], NOW).also, 'Y encima, 64 páginas en un solo día.')
  })
})
