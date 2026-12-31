import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatDateTime } from './book.ts'
import {
  booksOnShelf,
  canFinishInYear,
  finishedIn,
  findDuplicate,
  finishDates,
  filterBooks,
  sortBooks,
  formatFinishDate,
  formatReadingDate,
  formatRecentDate,
  lastStartDate,
  goalStatus,
  isValidGoal,
  homeGreeting,
  homeSummary,
  largeCoverUrl,
  moveToShelf,
  plainDescription,
  librarySince,
  readerStats,
  pageCounter,
  readingProgress,
  setCurrentPage,
  setNotes,
  withBookDefaults,
  newBook,
  pageAtPercent,
  savedCopies,
  rateBook,
  setFinishedAt,
  setFinishedYear,
  setStartedAt,
  type Book,
  type BookInfo,
  bookMatch,
  setFormat,
  setNextUp,
  type Shelf,
} from './book.ts'

const info: BookInfo = { id: 'v1', title: 'Dune', authors: ['Frank Herbert'], coverUrl: null, publishedYear: 1965, pageCount: 600, description: null }
const T0 = Date.UTC(2026, 0, 10)
const T1 = Date.UTC(2026, 1, 1)

describe('newBook', () => {
  it('adds a book to the chosen shelf without rating', () => {
    const book = newBook(info, 'want', T0)
    assert.equal(book.shelf, 'want')
    assert.equal(book.rating, null)
    assert.equal(book.addedAt, T0)
    assert.equal(book.updatedAt, T0)
    assert.equal(book.startedAt, null)
    assert.equal(book.finishedAt, null)
  })

  it('stamps startedAt when added as reading and finishedAt when added as read', () => {
    assert.equal(newBook(info, 'reading', T0).startedAt, T0)
    assert.equal(newBook(info, 'read', T0).finishedAt, T0)
  })
})

describe('moveToShelf', () => {
  it('moving to reading stamps startedAt and clears finishedAt', () => {
    const read = newBook(info, 'read', T0)
    const moved = moveToShelf(read, 'reading', T1)
    assert.equal(moved.shelf, 'reading')
    assert.equal(moved.startedAt, T1)
    assert.equal(moved.finishedAt, null)
    assert.equal(moved.updatedAt, T1)
  })

  it('moving to read stamps finishedAt and keeps startedAt', () => {
    const reading = newBook(info, 'reading', T0)
    const moved = moveToShelf(reading, 'read', T1)
    assert.equal(moved.finishedAt, T1)
    assert.equal(moved.startedAt, T0)
  })

  it('does not give the next reading the start of the one that ended', () => {
    const read = moveToShelf(newBook(info, 'reading', T0), 'read', T1)
    const again = moveToShelf(moveToShelf(read, 'want', T1 + 1), 'read', T1 + 2)
    assert.equal(again.startedAt, null)
    assert.deepEqual(again.pastReads, [{ startedAt: T0, finishedAt: T1 }])
  })

  it('moving to the same shelf returns the same book', () => {
    const book = newBook(info, 'want', T0)
    assert.equal(moveToShelf(book, 'want', T1), book)
  })
})

describe('rateBook', () => {
  it('stores a rating in quarters of a star', () => {
    const rated = rateBook(newBook(info, 'read', T0), 4, T1)
    assert.equal(rated.rating, 4)
    assert.equal(rateBook(rated, 4.5, T1).rating, 4.5)
    assert.equal(rateBook(rated, 0.25, T1).rating, 0.25)
    assert.equal(rateBook(rated, 3.75, T1).rating, 3.75)
    assert.equal(rated.updatedAt, T1)
  })

  it('clears the rating with null', () => {
    const rated = rateBook(newBook(info, 'read', T0), 4, T1)
    assert.equal(rateBook(rated, null, T1).rating, null)
  })

  it('rejects ratings outside 0.25..5 or not in quarters', () => {
    const book = newBook(info, 'read', T0)
    for (const bad of [0, -1, 5.25, 6, 2.3, Number.NaN]) {
      assert.throws(() => rateBook(book, bad, T1), /rating/i)
    }
  })
})

function book(id: string, shelf: Book['shelf'], patch: Partial<Book> = {}): Book {
  return { ...newBook({ ...info, id, title: id }, shelf, T0), ...patch }
}

describe('booksOnShelf', () => {
  it('lists only the shelf, most recently updated first', () => {
    const books = [book('a', 'want', { updatedAt: 1 }), book('b', 'read'), book('c', 'want', { updatedAt: 3 })]
    assert.deepEqual(booksOnShelf(books, 'want').map((b) => b.id), ['c', 'a'])
  })
})

describe('homeSummary', () => {
  const now = Date.UTC(2026, 11, 4)

  it('counts read books without a finish date, which no year can count', () => {
    const books = [
      book('a', 'read', { finishedAt: null }),
      book('b', 'read', { finishedAt: null }),
      book('c', 'read', { finishedAt: Date.UTC(2026, 2, 1) }),
      book('d', 'reading', { finishedAt: null }),
    ]
    const summary = homeSummary(books, now)
    assert.equal(summary.undatedRead, 2)
    assert.equal(summary.readThisYear, 1)
  })

  it('picks the most recent reading book as current and the oldest want-to-read as next', () => {
    const books = [
      book('r1', 'reading', { startedAt: 1 }),
      book('r2', 'reading', { startedAt: 5 }),
      book('w1', 'want', { addedAt: 9 }),
      book('w2', 'want', { addedAt: 2 }),
    ]
    const summary = homeSummary(books, now)
    assert.deepEqual(summary.reading.map((b) => b.id), ['r2', 'r1'])
    assert.equal(summary.next?.id, 'w2')
  })

  it('counts books read this year, their average rating and the want-to-read backlog', () => {
    const books = [
      book('a', 'read', { finishedAt: Date.UTC(2026, 3, 1), rating: 5 }),
      book('b', 'read', { finishedAt: Date.UTC(2026, 5, 1), rating: 2 }),
      book('c', 'read', { finishedAt: Date.UTC(2026, 6, 1), rating: null }),
      book('d', 'read', { finishedAt: Date.UTC(2025, 6, 1), rating: 1 }),
      book('e', 'want'),
    ]
    const summary = homeSummary(books, now)
    assert.equal(summary.readThisYear, 3)
    assert.equal(summary.averageRating, 3.5)
    assert.equal(summary.wantCount, 1)
  })

  it('lists the last read books, newest first, at most 10', () => {
    const books = Array.from({ length: 12 }, (_, i) => book(`b${i}`, 'read', { finishedAt: i }))
    const summary = homeSummary(books, now)
    assert.equal(summary.lastRead.length, 10)
    assert.equal(summary.lastRead[0]?.id, 'b11')
  })

  it('is empty for an empty library', () => {
    const summary = homeSummary([], now)
    assert.equal(summary.isEmpty, true)
    assert.equal(summary.next, null)
    assert.equal(summary.averageRating, null)
  })
})

describe('homeSummary, the waiting list', () => {
  const now = new Date(2026, 11, 17, 12).getTime()

  it('counts readings dated only by year in their year', () => {
    const finishedAt = new Date(2026, 0, 1, 12).getTime()
    const books = [
      book('y', 'read', { finishedAt, finishedYearOnly: true }),
      book('p', 'reading', { pastReads: [{ startedAt: null, finishedAt, finishedYearOnly: true }] }),
    ]
    assert.equal(homeSummary(books, now).readThisYear, 2)
  })

  it('lists the books waiting, oldest first and at most 10, while something is being read', () => {
    const want = Array.from({ length: 12 }, (_, i) => book(`w${i}`, 'want', { addedAt: 100 - i }))
    const { waiting } = homeSummary([book('r', 'reading'), ...want], now)
    assert.equal(waiting.length, 10)
    assert.equal(waiting[0]?.id, 'w11')
  })

  it('leaves the featured next book out of the waiting list when nothing is being read', () => {
    const summary = homeSummary([book('w1', 'want', { addedAt: 1 }), book('w2', 'want', { addedAt: 2 })], now)
    assert.equal(summary.next?.id, 'w1')
    assert.deepEqual(summary.waiting.map((b) => b.id), ['w2'])
  })
})

describe('homeGreeting', () => {
  const at = (hour: number) => new Date(2026, 11, 17, hour).getTime()
  const greeting = (books: Book[], hour = 16) => homeGreeting(homeSummary(books, at(hour)), at(hour))
  const line = (books: Book[]) => greeting(books).line

  it('greets by the time of day', () => {
    const hello = (hour: number) => greeting([], hour).hello
    assert.deepEqual([5, 6, 13, 14, 20, 21].map(hello), [
      'Buenas noches.',
      'Buenos días.',
      'Buenos días.',
      'Buenas tardes.',
      'Buenas tardes.',
      'Buenas noches.',
    ])
  })

  it('tells how many pages are left', () => {
    const reading = (currentPage: number | null, pageCount: number | null = 211) =>
      line([book('La carretera', 'reading', { currentPage, pageCount })])
    assert.equal(reading(150), 'Te quedan 61 páginas de tu lectura actual.')
    assert.equal(reading(210), 'Te queda 1 página de tu lectura actual.')
    assert.equal(reading(211), 'Has llegado a la última página de tu lectura actual.')
    assert.equal(reading(null), 'Tu lectura te espera.')
    assert.equal(reading(40, null), 'Tu lectura te espera.')
  })

  it('names the book when several are being read', () => {
    const books = [
      book('Dune', 'reading', { startedAt: 2, currentPage: 100, pageCount: 600 }),
      book('Emma', 'reading', { startedAt: 1 }),
    ]
    assert.equal(line(books), 'Te quedan 500 páginas de Dune.')
  })

  it('invites to start a book when none is being read', () => {
    assert.equal(line([book('w', 'want')]), '¿Empezamos un libro?')
    assert.equal(line([book('r', 'read')]), '¿Qué leemos ahora?')
  })
})

describe('readerStats', () => {
  it('counts finished books once, with the pages of every reading and the five-star ones', () => {
    const books = [
      book('a', 'read', { finishedAt: null, rating: 5, pageCount: 100 }),
      book('b', 'read', { finishedAt: 10, rating: 4, pageCount: 200, pastReads: [{ startedAt: null, finishedAt: 5 }] }),
      book('c', 'reading', { rating: 5, pageCount: 300, pastReads: [{ startedAt: null, finishedAt: 5 }] }),
      book('d', 'reading', { rating: 5, pageCount: 1000 }),
      book('e', 'read', { pageCount: null }),
      book('f', 'want'),
    ]
    assert.deepEqual(readerStats(books), { finished: 4, pages: 800, fiveStars: 2 })
  })

  it('is all zeros for an empty library', () => {
    assert.deepEqual(readerStats([]), { finished: 0, pages: 0, fiveStars: 0 })
  })
})

describe('librarySince', () => {
  it('is the month of the oldest known addition, ignoring imports without a date', () => {
    const march = new Date(2019, 2, 5).getTime()
    const books = [book('a', 'read', { addedAt: 0 }), book('b', 'want', { addedAt: march }), book('c', 'want', { addedAt: T0 })]
    assert.equal(librarySince(books), 'marzo de 2019')
    assert.equal(librarySince([book('a', 'read', { addedAt: 0 })]), null)
  })
})

describe('reading dates', () => {
  const now = Date.UTC(2026, 11, 4, 12)
  const start = Date.UTC(2026, 10, 20, 12)
  const finish = Date.UTC(2026, 11, 1, 12)

  it('changes the start date and stamps updatedAt', () => {
    const reading = newBook(info, 'reading', T0)
    const changed = setStartedAt(reading, start, now)
    assert.equal(changed.startedAt, start)
    assert.equal(changed.updatedAt, now)
    assert.equal(changed.shelf, 'reading')
  })

  it('changes the finish date of a read book', () => {
    const read = { ...newBook(info, 'read', T0), startedAt: start }
    assert.equal(setFinishedAt(read, finish, now).finishedAt, finish)
  })

  it('rejects dates in the future', () => {
    const read = newBook(info, 'read', T0)
    assert.throws(() => setStartedAt(read, now + 86_400_000, now), /future/i)
    assert.throws(() => setFinishedAt(read, now + 86_400_000, now), /future/i)
  })

  it('rejects a finish date before the start date and a start date after the finish date', () => {
    const read = { ...newBook(info, 'read', finish), startedAt: start }
    assert.throws(() => setFinishedAt(read, start - 86_400_000, now), /before/i)
    assert.throws(() => setStartedAt(read, finish + 86_400_000, now), /after/i)
  })

  it('only sets a finish date on read books', () => {
    const reading = newBook(info, 'reading', T0)
    assert.throws(() => setFinishedAt(reading, finish, now), /read/i)
  })

  it('formats dates in Spanish', () => {
    assert.equal(formatReadingDate(Date.UTC(2026, 11, 4, 12)), '4 dic 2026')
  })
})

describe('homeSummary local year', () => {
  it('counts a book finished just after local midnight on January 1 in the new year', () => {
    const newYear = new Date(2026, 0, 1, 0, 30).getTime()
    const summary = homeSummary([book('ny', 'read', { finishedAt: newYear })], new Date(2026, 5, 1).getTime())
    assert.equal(summary.readThisYear, 1)
  })
})

describe('largeCoverUrl', () => {
  it('asks Google Books for a 600px wide cover', () => {
    const url = 'https://books.google.com/books/content?id=abc&printsec=frontcover&img=1&zoom=1&source=gbs_api'
    assert.equal(largeCoverUrl(url), `${url}&fife=w600`)
  })

  it('asks Open Library for the large cover size', () => {
    assert.equal(largeCoverUrl('https://covers.openlibrary.org/b/id/42-M.jpg'), 'https://covers.openlibrary.org/b/id/42-L.jpg')
    assert.equal(
      largeCoverUrl('https://covers.openlibrary.org/b/isbn/9780441013593-M.jpg?default=false'),
      'https://covers.openlibrary.org/b/isbn/9780441013593-L.jpg?default=false',
    )
  })

  it('leaves other and missing urls unchanged', () => {
    assert.equal(largeCoverUrl('https://example.com/a.jpg'), 'https://example.com/a.jpg')
    assert.equal(largeCoverUrl(null), null)
  })
})

describe('plainDescription', () => {
  it('strips html tags, turns <br> into new lines and drops leading punctuation', () => {
    assert.equal(plainDescription('. La carretera <b>es</b> la historia<br/>de un viaje. '), 'La carretera es la historia\nde un viaje.')
  })

  it('strips markdown emphasis and headings but keeps lone asterisks and snake_case', () => {
    assert.equal(
      plainDescription('*Premio Pulitzer 2007* Una **demoledora** fábula\n## Sobre el autor\n__McCarthy__ y _la_ mar'),
      'Premio Pulitzer 2007 Una demoledora fábula\nSobre el autor\nMcCarthy y la mar',
    )
    assert.equal(plainDescription('5 * 3 = 15 en file_name'), '5 * 3 = 15 en file_name')
  })
})

describe('reading progress', () => {
  const reading = newBook(info, 'reading', T0)

  it('new books start without page or notes', () => {
    assert.equal(reading.currentPage, null)
    assert.equal(reading.notes, null)
  })

  it('stores the current page of a book being read and reports progress', () => {
    const book = setCurrentPage(reading, 150, T1)
    assert.equal(book.currentPage, 150)
    assert.equal(book.updatedAt, T1)
    assert.equal(readingProgress(book), 0.25)
  })

  it('rejects negative, fractional or beyond-the-end pages', () => {
    assert.throws(() => setCurrentPage(reading, -1, T1), RangeError)
    assert.throws(() => setCurrentPage(reading, 2.5, T1), RangeError)
    assert.throws(() => setCurrentPage(reading, 601, T1), RangeError)
  })

  it('accepts any page when the page count is unknown, without a progress ratio', () => {
    const book = setCurrentPage({ ...reading, pageCount: null }, 900, T1)
    assert.equal(book.currentPage, 900)
    assert.equal(readingProgress(book), null)
  })

  it('only books on Leyendo have a current page', () => {
    assert.throws(() => setCurrentPage(newBook(info, 'want', T0), 10, T1), RangeError)
  })

  it('logs the pages read each day, one entry a day', () => {
    const day = (d: number, hour: number) => new Date(2026, 11, d, hour).getTime()
    const started = { ...reading, startedAt: day(1, 9) }
    const first = setCurrentPage(started, 40, day(1, 10))
    const sameDay = setCurrentPage(first, 60, day(1, 23))
    const nextDay = setCurrentPage(sameDay, 100, day(2, 0))
    assert.deepEqual(nextDay.pageLog, [
      { at: day(1, 23), from: 0, to: 60 },
      { at: day(2, 0), from: 60, to: 100 },
    ])
  })

  it('a reading started again the same day keeps its own log entry', () => {
    const at = (hour: number) => new Date(2026, 11, 1, hour).getTime()
    const read = moveToShelf(setCurrentPage({ ...reading, startedAt: at(1) }, 500, at(2)), 'read', at(3))
    const again = setCurrentPage(moveToShelf(read, 'reading', at(4)), 10, at(5))
    assert.deepEqual(again.pageLog, [
      { at: at(2), from: 0, to: 500 },
      { at: at(5), from: 0, to: 10 },
    ])
  })

  it('starting a new reading clears the old page', () => {
    const finished = moveToShelf(setCurrentPage(reading, 600, T1), 'read', T1)
    assert.equal(finished.currentPage, 600)
    assert.equal(moveToShelf(finished, 'reading', T1).currentPage, null)
  })
})

describe('notes', () => {
  const book = newBook(info, 'want', T0)

  it('stores trimmed notes and clears empty ones', () => {
    const noted = setNotes(book, '  Releer el capítulo 3  ', T1)
    assert.equal(noted.notes, 'Releer el capítulo 3')
    assert.equal(noted.updatedAt, T1)
    assert.equal(setNotes(noted, '   ', T1).notes, null)
  })

  it('rejects notes longer than 5000 characters', () => {
    assert.throws(() => setNotes(book, 'a'.repeat(5001), T1), RangeError)
  })
})

describe('withBookDefaults', () => {
  it('fills fields that books saved before progress and notes do not have', () => {
    const { currentPage: _page, notes: _notes, ...old } = newBook(info, 'want', T0)
    assert.deepEqual(withBookDefaults(old), newBook(info, 'want', T0))
  })
})

describe('filterBooks and sortBooks', () => {
  const make = (id: string, title: string, author: string, extra: Partial<Book>): Book => ({
    ...newBook({ ...info, id, title, authors: [author] }, 'read', T0),
    ...extra,
  })
  const books = [
    make('a', 'Él', 'Ursula K. Le Guin', { rating: 3, finishedAt: 3, updatedAt: 9 }),
    make('b', 'Dune', 'Frank Herbert', { rating: 5, finishedAt: 1, updatedAt: 8 }),
    make('c', 'carretera, La', 'Cormac McCarthy', { rating: null, finishedAt: 2, updatedAt: 7 }),
  ]

  it('finds books by title or author ignoring case and accents', () => {
    assert.deepEqual(filterBooks(books, 'el').map((b) => b.id), ['a'])
    assert.deepEqual(filterBooks(books, 'HERBERT').map((b) => b.id), ['b'])
    assert.deepEqual(filterBooks(books, '  ').map((b) => b.id), ['a', 'b', 'c'])
  })

  it('sorts by date: finish date on Leídos, newest first', () => {
    assert.deepEqual(sortBooks(books, 'date', 'read').map((b) => b.id), ['a', 'c', 'b'])
  })

  it('sorts by date: start date on Leyendo, added date on Por leer', () => {
    const reading = books.map((b, i) => ({ ...b, shelf: 'reading' as const, startedAt: i }))
    assert.deepEqual(sortBooks(reading, 'date', 'reading').map((b) => b.id), ['c', 'b', 'a'])
    const want = books.map((b, i) => ({ ...b, shelf: 'want' as const, addedAt: 10 - i }))
    assert.deepEqual(sortBooks(want, 'date', 'want').map((b) => b.id), ['a', 'b', 'c'])
  })

  it('sorts by title and by author alphabetically, ignoring case and accents', () => {
    assert.deepEqual(sortBooks(books, 'title', 'read').map((b) => b.id), ['c', 'b', 'a'])
    assert.deepEqual(sortBooks(books, 'author', 'read').map((b) => b.id), ['c', 'b', 'a'])
  })

  it('sorts by rating, best first and unrated last', () => {
    assert.deepEqual(sortBooks(books, 'rating', 'read').map((b) => b.id), ['b', 'a', 'c'])
  })

  const volume = (id: string, name: string, position: number | null, extra: Partial<Book>) =>
    make(id, id, 'X', { series: { name, position }, ...extra })
  const saga = [
    volume('s3', 'Saga', 3, { finishedAt: 9, rating: 4 }),
    make('x', 'x', 'X', { finishedAt: 8, rating: 5 }),
    volume('s1', 'SAGA', 1, { finishedAt: 7, rating: 4 }),
    volume('s?', 'Saga', null, { finishedAt: 6, rating: 4 }),
    make('y', 'y', 'X', { finishedAt: 5, rating: 4 }),
    volume('s2', 'Saga', 2, { finishedAt: 4, rating: 5 }),
  ]

  it('keeps a series together and in order, where the first of its books falls', () => {
    assert.deepEqual(sortBooks(saga, 'date', 'read').map((b) => b.id), ['s1', 's2', 's3', 's?', 'x', 'y'])
    assert.deepEqual(sortBooks(saga, 'title', 'read').map((b) => b.id), ['s1', 's2', 's3', 's?', 'x', 'y'])
    assert.deepEqual(sortBooks(saga, 'author', 'read').map((b) => b.id), ['s1', 's2', 's3', 's?', 'x', 'y'])
  })

  it('by rating, keeps a series in order among its books with the same stars', () => {
    assert.deepEqual(sortBooks(saga, 'rating', 'read').map((b) => b.id), ['x', 's2', 's1', 's3', 's?', 'y'])
  })

  it('sorts by pages, shortest first and unknown last, without keeping series together', () => {
    const pages: Record<string, number | null> = { s3: 200, x: 350, s1: 900, 's?': null, y: 0, s2: 350 }
    const sized = saga.map((b) => ({ ...b, pageCount: pages[b.id] ?? null }))
    assert.deepEqual(sortBooks(sized, 'pages', 'read').map((b) => b.id), ['s3', 's2', 'x', 's1', 's?', 'y'])
  })
})

describe('yearly goal', () => {
  // 1 July 2026 at noon: just under half of the year (181.5 of 365 days) has gone by.
  const JULY = new Date(2026, 6, 1, 12).getTime()

  it('accepts whole goals from 1 to 999 books', () => {
    assert.equal(isValidGoal(24), true)
    assert.equal(isValidGoal(0), false)
    assert.equal(isValidGoal(1000), false)
    assert.equal(isValidGoal(2.5), false)
  })

  it('reports progress and books left', () => {
    const status = goalStatus(24, 6, JULY)
    assert.equal(status.ratio, 0.25)
    assert.equal(status.remaining, 18)
  })

  it('compares with the pace the year asks for', () => {
    assert.deepEqual(pick(goalStatus(24, 11, JULY)), { pace: 'on-track', by: 0 })
    assert.deepEqual(pick(goalStatus(24, 14, JULY)), { pace: 'ahead', by: 3 })
    assert.deepEqual(pick(goalStatus(24, 9, JULY)), { pace: 'behind', by: 2 })
  })

  it('is done once the goal is reached, and never goes past 100 %', () => {
    const status = goalStatus(24, 30, JULY)
    assert.equal(status.pace, 'done')
    assert.equal(status.ratio, 1)
    assert.equal(status.remaining, 0)
  })
})

function pick(status: { pace: string; by: number }) {
  return { pace: status.pace, by: status.by }
}

describe('page count 0 (Google Books sometimes sends it)', () => {
  it('is treated as unknown: any page is accepted and there is no ratio', () => {
    const book = setCurrentPage({ ...newBook(info, 'reading', T0), pageCount: 0 }, 120, T1)
    assert.equal(book.currentPage, 120)
    assert.equal(readingProgress(book), null)
  })
})

describe('re-reads keep their history', () => {
  const finished = book('a', 'read', { startedAt: Date.UTC(2025, 0, 5), finishedAt: Date.UTC(2025, 1, 1) })

  it('archives the finished reading when the book leaves Leídos', () => {
    const reread = moveToShelf(finished, 'reading', T1)
    assert.deepEqual(reread.pastReads, [{ startedAt: Date.UTC(2025, 0, 5), finishedAt: Date.UTC(2025, 1, 1) }])
    assert.equal(reread.startedAt, T1)
    assert.equal(reread.finishedAt, null)
    const again = moveToShelf(reread, 'read', T1 + 1)
    assert.deepEqual(finishDates(again), [Date.UTC(2025, 1, 1), T1 + 1])
  })

  it('also keeps it when the book goes back to Por leer', () => {
    assert.equal(moveToShelf(finished, 'want', T1).pastReads.length, 1)
  })

  it('does not archive a book without a finish date', () => {
    assert.deepEqual(moveToShelf(book('b', 'read', { finishedAt: null }), 'reading', T1).pastReads, [])
  })

  it('counts every reading finished this year, re-reads included, rating once per book', () => {
    const now = Date.UTC(2026, 11, 4)
    const books = [
      book('x', 'read', { finishedAt: Date.UTC(2026, 5, 1), rating: 4, pastReads: [{ startedAt: null, finishedAt: Date.UTC(2026, 1, 1) }] }),
      book('y', 'reading', { rating: 2, pastReads: [{ startedAt: null, finishedAt: Date.UTC(2026, 2, 1) }] }),
      book('z', 'reading', { pastReads: [{ startedAt: null, finishedAt: Date.UTC(2025, 2, 1) }] }),
    ]
    const summary = homeSummary(books, now)
    assert.equal(summary.readThisYear, 3)
    assert.equal(summary.averageRating, 3)
  })

  it('loads older books without history or ISBN', () => {
    const { pastReads: _p, isbn: _i, ...old } = finished
    const loaded = withBookDefaults(old)
    assert.deepEqual(loaded.pastReads, [])
    assert.equal(loaded.isbn, null)
  })
})

describe('findDuplicate', () => {
  const saved = [
    book('g1', 'read', { title: 'Dune', authors: ['Frank Herbert'], isbn: '9780441013593' }),
    book('g2', 'want', { title: 'Emma', authors: ['Jane Austen'] }),
  ]

  it('matches the same ISBN under another id', () => {
    assert.equal(findDuplicate(saved, { id: 'ol:1', title: 'Dune (edición)', authors: [], isbn: '9780441013593' })?.id, 'g1')
  })

  it('matches title and first author ignoring case and accents', () => {
    assert.equal(findDuplicate(saved, { id: 'ol:2', title: 'ÉMMA', authors: ['jane austen'], isbn: null })?.id, 'g2')
  })

  it('matches an author written with and without a stroked letter', () => {
    const lem = [book('g3', 'want', { title: 'El invencible', authors: ['Stanisław Lem'] })]
    assert.equal(findDuplicate(lem, { id: 'x', title: 'El Invencible', authors: ['Stanislaw Lem'], isbn: null })?.id, 'g3')
  })

  it('ignores the book itself and different works', () => {
    assert.equal(findDuplicate(saved, { id: 'g1', title: 'Dune', authors: ['Frank Herbert'], isbn: '9780441013593' }), undefined)
    assert.equal(findDuplicate(saved, { id: 'n', title: 'Emma', authors: ['Otra autora'], isbn: null }), undefined)
  })
})

describe('canFinishInYear', () => {
  it('takes read books without a finish date that did not start after that year', () => {
    const undated = { finishedAt: null, startedAt: null }
    assert.equal(canFinishInYear(book('a', 'read', undated), 2026), true)
    assert.equal(canFinishInYear(book('a', 'read', { ...undated, startedAt: T0 }), 2026), true)
    assert.equal(canFinishInYear(book('a', 'read', { ...undated, startedAt: T0 }), 2025), false)
    assert.equal(canFinishInYear(book('a', 'read', { finishedAt: T1 }), 2026), false)
    assert.equal(canFinishInYear(book('a', 'want', undated), 2026), false)
  })
})

describe('finishedIn', () => {
  const now = new Date(2026, 11, 22, 10).getTime()
  const spring = new Date(2026, 4, 2, 12).getTime()

  it('moves a book to Leídos with only its year, or without a date', () => {
    const last = finishedIn(book('a', 'want', { startedAt: null, finishedAt: null }), 2025, now)
    assert.deepEqual([last.shelf, formatFinishDate(last)], ['read', '2025'])
    const some = finishedIn(book('a', 'want', { startedAt: null, finishedAt: null }), null, now)
    assert.deepEqual([some.shelf, some.finishedAt], ['read', null])
  })
  it('corrects the date of one already read, without adding a reading', () => {
    const today = book('a', 'read', { startedAt: null, finishedAt: now })
    const last = finishedIn(today, 2025, now)
    assert.equal(formatFinishDate(last), '2025')
    const some = finishedIn(last, null, now)
    assert.equal(some.finishedAt, null)
    assert.equal('finishedYearOnly' in some, false)
    assert.deepEqual([last.pastReads, some.pastReads], [[], []])
  })
  it('drops a start date later than that year, and keeps the others', () => {
    const reading = book('a', 'reading', { startedAt: spring, finishedAt: null })
    assert.equal(finishedIn(reading, 2025, now).startedAt, null)
    assert.equal(finishedIn(reading, 2026, now).startedAt, spring)
    assert.equal(finishedIn(reading, null, now).startedAt, spring)
  })
})

describe('finished in a year, day unknown', () => {
  const now = new Date(2026, 11, 17, 10).getTime()
  const undated = (extra: Partial<Book> = {}) => book('a', 'read', { startedAt: null, finishedAt: null, ...extra })

  it('counts in that year and shows only the year', () => {
    const marked = setFinishedYear(undated({ rating: 4 }), 2026, now)
    assert.equal(marked.finishedYearOnly, true)
    assert.equal(marked.updatedAt, now)
    assert.equal(formatFinishDate(marked), '2026')
    const summary = homeSummary([marked], now)
    assert.equal(summary.readThisYear, 1)
    assert.equal(summary.averageRating, 4)
    assert.equal(summary.undatedRead, 0)
  })

  it('sorts after the books with an exact day in the same year', () => {
    const exact = book('b', 'read', { finishedAt: new Date(2026, 1, 3).getTime() })
    const marked = setFinishedYear(undated(), 2026, now)
    assert.deepEqual(homeSummary([marked, exact], now).lastRead.map((b) => b.id), ['b', 'a'])
  })

  it('never finishes before the start date', () => {
    const startedAt = new Date(2026, 4, 2, 12).getTime()
    assert.equal(setFinishedYear(undated({ startedAt }), 2026, now).finishedAt, startedAt)
    assert.throws(() => setFinishedYear(undated({ startedAt }), 2025, now), RangeError)
  })

  it('rejects future years and books that are not read', () => {
    assert.throws(() => setFinishedYear(undated(), 2027, now), RangeError)
    assert.throws(() => setFinishedYear(book('a', 'reading'), 2026, now), RangeError)
  })

  it('accepts a start date later in the same year, but not in a later year', () => {
    const marked = setFinishedYear(undated(), 2026, now)
    const startedAt = new Date(2026, 4, 2, 12).getTime()
    const started = setStartedAt(marked, startedAt, now)
    assert.equal(started.startedAt, startedAt)
    assert.equal(started.finishedAt, startedAt)
    assert.equal(formatFinishDate(started), '2026')
    const older = setFinishedYear(undated(), 2025, now)
    assert.throws(() => setStartedAt(older, startedAt, now), RangeError)
  })

  it('offers start dates up to the finish day, the end of its year or today', () => {
    const exact = new Date(2026, 1, 3).getTime()
    assert.equal(lastStartDate(undated(), now), now)
    assert.equal(lastStartDate(undated({ finishedAt: exact }), now), exact)
    assert.equal(lastStartDate(setFinishedYear(undated(), 2026, now), now), now)
    assert.equal(new Date(lastStartDate(setFinishedYear(undated(), 2025, now), now)).getFullYear(), 2025)
  })

  it('becomes an exact date when the reader sets the day', () => {
    const day = new Date(2026, 2, 5, 12).getTime()
    const exact = setFinishedAt(setFinishedYear(undated(), 2026, now), day, now)
    assert.equal('finishedYearOnly' in exact, false)
    assert.equal(formatFinishDate(exact), '5 mar 2026')
  })

  it('keeps the year in the history of a re-read, and dates the new reading exactly', () => {
    const marked = setFinishedYear(undated(), 2026, now)
    const reread = moveToShelf(marked, 'reading', now)
    assert.equal('finishedYearOnly' in reread, false)
    assert.deepEqual(reread.pastReads, [{ startedAt: null, finishedAt: marked.finishedAt, finishedYearOnly: true }])
    assert.equal(formatFinishDate(reread.pastReads[0]!), '2026')
    assert.equal('finishedYearOnly' in moveToShelf(reread, 'read', now), false)
  })
})

describe('leaving a book unfinished', () => {
  const info = { id: 'd', title: 'D', authors: [], coverUrl: null, publishedYear: null, pageCount: 300, description: null }
  const reading: Book = { ...newBook(info, 'reading', 10), currentPage: 120 }

  it('remembers when and where, and is neither finished nor waiting', () => {
    const dropped = moveToShelf(reading, 'dropped', 20)
    assert.deepEqual([dropped.shelf, dropped.droppedAt, dropped.currentPage, dropped.startedAt, dropped.finishedAt], ['dropped', 20, 120, 10, null])
    const home = homeSummary([dropped], 30)
    assert.deepEqual([home.reading.length, home.wantCount, home.lastRead.length, home.readThisYear], [0, 0, 0, 0])
    assert.equal(readerStats([dropped]).finished, 0)
  })
  it('picks the reading up where it was', () => {
    const resumed = moveToShelf(moveToShelf(reading, 'dropped', 20), 'reading', 30)
    assert.deepEqual([resumed.currentPage, resumed.startedAt, 'droppedAt' in resumed], [120, 10, false])
  })
})

describe('formatRecentDate', () => {
  it('names the year only when it is another one', () => {
    const now = Date.UTC(2026, 11, 17, 12)
    assert.equal(formatRecentDate(Date.UTC(2026, 10, 28, 12), now), '28 nov')
    assert.equal(formatRecentDate(Date.UTC(2025, 10, 28, 12), now), '28 nov 2025')
  })
})

describe('pageCounter', () => {
  it('says the page, the total and the share of the book', () => {
    assert.equal(pageCounter({ currentPage: null, pageCount: 760 }), '0 / 760 pág. · 0 %')
    assert.equal(pageCounter({ currentPage: 190, pageCount: 760 }), '190 / 760 pág. · 25 %')
    assert.equal(pageCounter({ currentPage: 900, pageCount: 760 }), '900 / 760 pág. · 100 %')
  })
  it('says what it can without a page count', () => {
    assert.equal(pageCounter({ currentPage: 40, pageCount: null }), 'Pág. 40')
    assert.equal(pageCounter({ currentPage: null, pageCount: null }), null)
  })
})

describe('formatDateTime', () => {
  it('adds the hour to the day', () => {
    assert.equal(formatDateTime(new Date(2026, 11, 17, 20, 5).getTime()), '17 dic 2026, 20:05')
    assert.equal(formatDateTime(new Date(2026, 11, 17, 0, 5).getTime()), '17 dic 2026, 00:05')
  })
})

describe('nextUp and format', () => {
  const now = new Date(2026, 11, 17, 12).getTime()
  const make = (id: string, shelf: Shelf, extra: Partial<Book> = {}) => ({ ...newBook({ id, title: id, authors: ['A'], coverUrl: null, publishedYear: null, pageCount: null, description: null }, shelf, 1), ...extra })
  it('puts the chosen one first on Inicio, the latest choice winning', () => {
    const books = [make('old', 'want', { addedAt: 1 }), make('b', 'want', { addedAt: 2, nextUp: 5 }), make('c', 'want', { addedAt: 3, nextUp: 9 })]
    const summary = homeSummary(books, now)
    assert.equal(summary.next?.id, 'c')
    assert.deepEqual(summary.waiting.map((b) => b.id), ['old', 'b'])
    assert.equal(homeSummary([make('x', 'reading', { nextUp: 9 }), books[0] as Book], now).next?.id, 'old')
  })
  it('chooses and takes back, and leaves the choice behind when it is started', () => {
    const chosen = setNextUp(make('a', 'want'), true, 7)
    assert.equal(chosen.nextUp, 7)
    assert.equal(setNextUp(chosen, false, 8).nextUp, undefined)
    assert.equal(moveToShelf(chosen, 'reading', 9).nextUp, undefined)
    assert.throws(() => setNextUp(make('r', 'read'), true, 7), RangeError)
  })
  it('keeps the format', () => {
    assert.equal(setFormat(make('a', 'read'), 'audio', 2).format, 'audio')
    assert.equal(setFormat(setFormat(make('a', 'read'), 'audio', 2), null, 3).format, undefined)
  })
  it('finds a book by its notes, quotes or series, and says where', () => {
    const book = make('a', 'read', { notes: 'Me recordó a un verano en Cádiz con mis primos', quotes: [{ id: 'q', text: 'El miedo mata la mente.', page: 1 }], series: { name: 'Dune', position: 1 } })
    assert.deepEqual(filterBooks([book], 'cadiz').map((b) => b.id), ['a'])
    assert.deepEqual(bookMatch(book, 'cádiz'), { where: 'notes', text: 'Me recordó a un verano en Cádiz con mis primos' })
    assert.equal(bookMatch(book, 'MIEDO')?.where, 'quote')
    assert.equal(bookMatch(book, 'dune')?.where, 'series')
    assert.equal(bookMatch(book, 'a'.repeat(3)), null)
    const long = make('l', 'read', { notes: `${'palabra '.repeat(20)}la parte que busco y ${'más '.repeat(20)}` })
    assert.match(bookMatch(long, 'busco')?.text ?? '', /^…la parte que busco.*…$/)
  })
})

describe('next in reading order', () => {
  const now = new Date(2026, 11, 18, 12).getTime()
  const make = (id: string, shelf: Shelf, addedAt: number, position?: number, extra: Partial<Book> = {}) => ({
    ...newBook({ id, title: id, authors: ['A'], coverUrl: null, publishedYear: null, pageCount: null, description: null }, shelf, 1),
    addedAt,
    ...(position !== undefined && { series: { name: 'Saga', position } }),
    ...extra,
  })
  it('starts a saga by its first volume waiting, even if added later', () => {
    assert.equal(homeSummary([make('v2', 'want', 1, 2), make('other', 'want', 2), make('v1', 'want', 3, 1)], now).next?.id, 'v1')
  })
  it('does not offer a volume while an earlier one is being read', () => {
    const summary = homeSummary([make('v2', 'want', 1, 2), make('v1', 'reading', 0, 1), make('other', 'want', 2)], now)
    assert.equal(summary.waiting[0]?.id, 'other')
    assert.deepEqual(summary.waiting.map((b) => b.id), ['other', 'v2'])
  })
  it('offers the next volume once the earlier ones are read, and keeps the reader\'s own choice', () => {
    assert.equal(homeSummary([make('v2', 'want', 1, 2), make('v1', 'read', 0, 1), make('other', 'want', 2)], now).next?.id, 'v2')
    assert.equal(homeSummary([make('v2', 'want', 1, 2, { nextUp: 5 }), make('v1', 'want', 3, 1)], now).next?.id, 'v2')
  })
})

describe('savedCopies', () => {
  it('knows a result by its id, its ISBN or its title and author', () => {
    const own = newBook({ ...info, id: 'gr:1', title: 'Dune', authors: ['Frank Herbert'], isbn: '9780441013593' }, 'read', 1)
    const result = (id: string, title: string, isbn: string | null = null) => ({ id, title, authors: ['Frank Herbert'], isbn })
    const copies = savedCopies([own], [result('gr:1', 'x'), result('g1', 'DUNE'), result('g2', 'Dune: edición especial', '9780441013593'), result('g3', 'El mesías de Dune')])
    assert.deepEqual([...copies.keys()], ['gr:1', 'g1', 'g2'])
  })
})

describe('pageAtPercent', () => {
  it('keeps the page when the share is the one it already had', () => {
    assert.equal(pageAtPercent({ currentPage: 333 }, 33, 1000), 333)
    assert.equal(pageAtPercent({ currentPage: 333 }, 34, 1000), 340)
    assert.equal(pageAtPercent({ currentPage: null }, 0, 1000), 0)
  })
})
