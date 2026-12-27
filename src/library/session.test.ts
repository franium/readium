import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, recordSession, removeSession, setSessionMinutes, type Book } from './book.ts'
import { activeSession, clockText, minutesOf, newSession, paceLine, sessionLabel, sessionLine, sessionNotice, sessionPace, sessionsTotal, timedReading, togglePause } from './session.ts'

const at = (day: number, hour = 12, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()
const reading = (extra: Partial<Book> = {}): Book => ({
  ...newBook({ id: 'a', title: 'A', authors: [], coverUrl: null, publishedYear: null, pageCount: 300, description: null }, 'reading', at(10)),
  ...extra,
})

describe('timing a sitting', () => {
  it('begins on the page noted, on the first one of a book begun today, or nobody knows where', () => {
    assert.equal(newSession(reading({ currentPage: 80 }), at(12)).from, 80)
    assert.equal(newSession(reading(), at(10, 20)).from, 0)
    assert.equal(newSession(reading(), at(12)).from, null)
  })

  it('goes on after closing the app, while its book is in the same reading', () => {
    const find = (book?: Book) => () => book
    const text = JSON.stringify(newSession(reading({ currentPage: 80 }), at(12)))
    assert.deepEqual(activeSession(text, find(reading())), { bookId: 'a', at: at(12), from: 80 })
    assert.equal(activeSession(text, find(undefined)), null)
    assert.equal(activeSession(text, find(reading({ shelf: 'read' }))), null)
    assert.equal(activeSession(text, find(reading({ startedAt: at(20) }))), null)
    // The date dialog gives noon, which may be after the clock started that day.
    assert.ok(activeSession(JSON.stringify({ bookId: 'a', at: at(12, 9), from: 0 }), find(reading({ startedAt: at(12) }))))
    assert.equal(activeSession(text, find(reading({ format: 'audio' }))), null)
    assert.deepEqual([activeSession('{', find(reading())), activeSession('null', find(reading())), activeSession(null, find(reading()))], [null, null, null])
  })

  it('says how long it has been', () => {
    assert.equal(minutesOf({ at: at(12, 10) }, at(12, 10, 23) + 59_000), 23)
    assert.equal(sessionLine({ at: at(12, 10) }, at(12, 11, 5)), 'Llevas 1 h 5 min leyendo.')
    assert.equal(sessionLine({ at: at(12, 10) }, at(12, 10)), 'Sesión en marcha. Buena lectura.')
  })
})

describe('pausing', () => {
  it('leaves out every pause, the one going on included, and survives being stored', () => {
    const start = newSession(reading({ currentPage: 80 }), at(12, 10))
    const paused = togglePause(start, at(12, 10, 20))
    assert.equal(minutesOf(paused, at(13)), 20)
    assert.equal(sessionLine(paused, at(13)), 'En pausa, con 20 min leídos.')
    const resumed = togglePause(paused, at(12, 11))
    assert.equal(minutesOf(resumed, at(12, 11, 10)), 30)
    const again = togglePause(resumed, at(12, 11, 10))
    assert.deepEqual(activeSession(JSON.stringify(again), () => reading()), again)
    assert.equal(minutesOf(togglePause(again, at(12, 12)), at(12, 12, 5)), 35)
  })
  it('says in the notification since when, or that it is paused', () => {
    const session = newSession(reading({ currentPage: 80 }), at(12, 21, 5))
    assert.deepEqual(sessionNotice(session, { title: 'Dune' }, at(12, 22)), { title: 'Dune', body: 'Leyendo desde las 21:05. Toca para volver al reloj.' })
    assert.equal(sessionNotice(togglePause(session, at(12, 21, 28)), { title: 'Dune' }, at(13)).body, 'En pausa, con 23 min leídos. Toca para seguir.')
  })
  it('shows the time as a clock', () => {
    assert.deepEqual([0, 249_999, 1_385_000, 3_729_000].map(clockText), ['0:00', '4:09', '23:05', '1:02:09'])
  })
})

describe('recordSession', () => {
  it('notes the page and the sitting together', () => {
    const book = recordSession(reading({ currentPage: 80 }), { at: at(12, 10), from: 80 }, 110, 45, at(12, 11))
    assert.deepEqual([book.currentPage, book.updatedAt], [110, at(12, 11)])
    assert.deepEqual(book.sessions, [{ at: at(12, 10), minutes: 45, from: 80, to: 110 }])
    assert.deepEqual(book.pageLog, [{ at: at(12, 11), from: 80, to: 110 }])
  })
  it('keeps the time of one without pages, and rejects impossible minutes', () => {
    const book = recordSession(reading({ currentPage: 80 }), { at: at(12), from: 80 }, 80, 5, at(12, 13))
    assert.deepEqual([book.pageLog, book.sessions?.length], [undefined, 1])
    for (const minutes of [0, 1.5, 1441]) assert.throws(() => recordSession(book, { at: 1, from: 0 }, 90, minutes, 2), RangeError)
  })
})

describe('sessionPace', () => {
  const session = (day: number, minutes: number, from: number, to: number) => ({ at: at(day), minutes, from, to })
  it('tells the pages an hour and the time left', () => {
    const book = reading({ currentPage: 60, sessions: [session(11, 60, 0, 40), session(12, 30, 40, 60)] })
    assert.deepEqual(sessionPace(book), { pagesPerHour: 40, minutesLeft: 360 })
    assert.equal(paceLine(book), 'Lees 40 páginas por hora: te quedan unas\u00a06\u00a0h.')
    assert.equal(paceLine({ ...book, currentPage: 280 }), 'Lees 40 páginas por hora: te quedan unos\u00a030\u00a0min.')
    assert.equal(paceLine({ ...book, pageCount: null }), 'Lees 40 páginas por hora.')
  })
  it('keeps quiet with little to go by, and forgets other readings and sittings of unknown start', () => {
    assert.equal(sessionPace(reading({ currentPage: 5, sessions: [session(11, 9, 0, 5)] })), null)
    assert.equal(sessionPace(reading({ currentPage: 90, sessions: [session(2, 60, 0, 40), session(12, 60, 90, 90)] })), null)
  })
})

describe('the record of sittings', () => {
  const sessions = [
    { at: new Date(2026, 10, 30, 22).getTime(), minutes: 60, from: 0, to: 40 },
    { at: at(12), minutes: 45, from: 40, to: 70 },
    { at: at(13), minutes: 20, from: 70, to: 70 },
  ]
  it('says each one, and what they add up to', () => {
    assert.deepEqual(sessions.map((s) => sessionLabel(s, at(24))), ['30 nov · 1 h · pág. 0 a 40', '12 dic · 45 min · pág. 40 a 70', '13 dic · 20 min'])
    assert.equal(sessionsTotal(sessions), '2 h 5 min en 3 sesiones')
    assert.equal(sessionsTotal(sessions.slice(1, 2)), '45 min en 1 sesión')
  })
  it('adds up the month, everything and the pace of the whole library', () => {
    assert.deepEqual(timedReading([reading({ sessions }), reading({ shelf: 'read' })], at(24)), { month: 65, total: 125, pagesPerHour: 40 })
    assert.deepEqual(timedReading([], at(24)), { month: 0, total: 0, pagesPerHour: null })
  })
  it('corrects or forgets one without touching the page', () => {
    const book = reading({ sessions, currentPage: 70 })
    assert.deepEqual(setSessionMinutes(book, at(12), 30, at(24)).sessions?.map((s) => s.minutes), [60, 30, 20])
    assert.throws(() => setSessionMinutes(book, at(12), 0, at(24)), RangeError)
    const without = removeSession(book, at(12), at(24))
    assert.deepEqual([without.sessions?.length, without.currentPage], [2, 70])
    assert.deepEqual(removeSession({ ...book, sessions: sessions.slice(0, 1) }, sessions[0]!.at, 1).sessions, [])
  })
})
