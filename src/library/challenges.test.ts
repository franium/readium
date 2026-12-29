import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { moveToShelf, newBook, type Book, type Shelf } from './book.ts'
import { challengeCandidates, challengeIdeas, challengeNews, challengeProgress, challengeTitle, createChallenges, progressText, yearsWithRoom, type Challenge, type ChallengeDraft } from './challenges.ts'
import { createSettingsStore } from './settings-store.ts'

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const NOW = at(2026, 12, 29)
const book = (id: string, shelf: Shelf, extra: Partial<Book> = {}): Book => ({
  ...newBook({ id, title: id, authors: [id], coverUrl: null, publishedYear: null, pageCount: 200, description: null }, shelf, at(2020, 1, 1)),
  startedAt: null,
  finishedAt: null,
  ...extra,
})
const read = (id: string, finishedAt: number | null, extra: Partial<Book> = {}) => book(id, 'read', { finishedAt, ...extra })
const taken = (draft: ChallengeDraft, year = 2027, createdAt = NOW): Challenge => ({ ...draft, id: 'c', year, createdAt, updatedAt: createdAt })
const done = (challenge: Challenge, ...books: Book[]) => challengeProgress(challenge, books).done

describe('challengeProgress', () => {
  it('counts from the first of its year, or from the day it was taken', () => {
    const long = { kind: 'long', target: 2 } as const
    const big = (id: string, date: number) => read(id, date, { pageCount: 600 })
    assert.equal(done(taken(long), big('a', at(2026, 12, 30)), big('b', at(2027, 1, 1)), big('c', at(2028, 1, 1))), 1)
    assert.equal(done(taken(long, 2026, at(2026, 6, 10)), big('a', at(2026, 6, 9)), big('b', at(2026, 6, 10))), 1)
  })

  it('leaves out short books, undated ones and those dated only by year, and counts a re-read once', () => {
    const books = [
      read('short', at(2027, 2, 1), { pageCount: 599 }),
      read('undated', null, { pageCount: 900 }),
      read('year', at(2027, 6, 1), { pageCount: 900, finishedYearOnly: true }),
      read('twice', at(2027, 6, 1), { pageCount: 900, pastReads: [{ startedAt: null, finishedAt: at(2027, 3, 1) }] }),
    ]
    const progress = challengeProgress(taken({ kind: 'long', target: 1 }), books)
    assert.deepEqual(progress.counted.map(({ id }) => id), ['twice'])
    assert.ok(progress.finished)
  })

  it('counts the books that waited for a year before they were begun', () => {
    const dusty = taken({ kind: 'dusty', target: 5 })
    const finishedAt = at(2027, 5, 1)
    assert.equal(done(dusty, read('old', finishedAt, { addedAt: at(2025, 1, 1), startedAt: at(2027, 4, 1) })), 1)
    assert.equal(done(dusty, read('slow', finishedAt, { addedAt: at(2025, 1, 1), startedAt: at(2025, 2, 1) })), 0)
    assert.equal(done(dusty, read('no date', finishedAt, { addedAt: 0 })), 0)
    assert.equal(done(dusty, read('again', finishedAt, { addedAt: at(2020, 1, 1), pastReads: [{ startedAt: null, finishedAt: at(2021, 1, 1) }] })), 0)
  })

  it('counts each new author once, and none already read, however the name is written', () => {
    const books = [
      read('before', at(2024, 1, 1), { authors: ['Stanisław Lem'] }),
      read('undated', null, { authors: ['Ana Ruiz'] }),
      read('1', at(2027, 1, 5), { authors: ['Stanislaw Lem'] }),
      read('2', at(2027, 1, 6), { authors: ['Ana Ruiz'] }),
      read('3', at(2027, 1, 7), { authors: ['Nueva Voz'] }),
      read('4', at(2027, 1, 8), { authors: ['Nueva Voz'] }),
      read('5', at(2027, 1, 9), { authors: [] }),
    ]
    assert.deepEqual(challengeProgress(taken({ kind: 'authors', target: 3 }), books).counted.map(({ id }) => id), ['3'])
  })

  it('counts the volumes read of a series, whenever that was', () => {
    const saga = (id: string, position: number, shelf: Shelf, extra: Partial<Book> = {}) => book(id, shelf, { series: { name: 'Saga', position }, ...extra })
    const challenge = taken({ kind: 'series', series: 'saga' })
    const books = [saga('1', 1, 'read'), saga('2', 2, 'read', { finishedAt: at(2025, 1, 1) }), saga('3', 3, 'want')]
    assert.deepEqual([done(challenge, ...books), challengeProgress(challenge, books).target], [2, 3])
    assert.deepEqual(challengeCandidates(challenge, books, NOW).map(({ id }) => id), ['3'])
    const finished = books.map((b) => (b.id === '3' ? moveToShelf(b, 'read', at(2027, 2, 1)) : b))
    assert.ok(challengeProgress(challenge, finished).finished)
    assert.equal(challengeNews([challenge], books, finished), '¡Reto cumplido! Terminar saga.')
    // Its series gone from the library: nothing to finish, not something finished.
    assert.equal(challengeProgress(challenge, []).finished, false)
  })
})

describe('challengeNews', () => {
  it('tells how far it goes, and says nothing of a book that does not count', () => {
    const challenge = taken({ kind: 'topic', topic: 'poetry', target: 2 })
    const before = [book('a', 'reading', { topics: ['poetry'] }), book('b', 'reading')]
    const finish = (id: string) => before.map((b) => (b.id === id ? moveToShelf(b, 'read', at(2027, 2, 1)) : b))
    assert.equal(challengeNews([challenge], before, finish('a')), 'Leer 2 libros de Poesía: 1 de 2.')
    assert.equal(challengeNews([challenge], before, finish('b')), null)
  })
})

describe('challengeIdeas', () => {
  it('offers only what the library can take on', () => {
    assert.deepEqual(challengeIdeas([], NOW).map(({ kind }) => kind), ['authors', 'long'])
    const books = [
      read('s1', at(2026, 1, 1), { series: { name: 'Saga', position: 1 }, topics: ['fantasy'] }),
      book('s2', 'want', { series: { name: 'Saga', position: 2 }, topics: ['fantasy'], addedAt: NOW }),
      book('p', 'want', { topics: ['poetry'], addedAt: at(2025, 1, 1) }),
    ]
    assert.deepEqual(challengeIdeas(books, NOW), [
      { kind: 'series', series: 'Saga' },
      { kind: 'dusty', target: 1 },
      { kind: 'authors', target: 3 },
      { kind: 'topic', topic: 'poetry', target: 1 },
      { kind: 'long', target: 1 },
    ])
  })
})

describe('yearsWithRoom', () => {
  it('opens the next year in December, and closes one with three', () => {
    const three = (year: number) => [1, 2, 3].map((n) => ({ ...taken({ kind: 'long', target: n }, year), id: String(n) }))
    assert.deepEqual(yearsWithRoom([], NOW), [2026, 2027])
    assert.deepEqual(yearsWithRoom(three(2026), NOW), [2027])
    assert.deepEqual(yearsWithRoom(three(2026), at(2026, 11, 30)), [])
  })
})

describe('the words of a challenge', () => {
  it('speaks of one and of several', () => {
    assert.equal(challengeTitle({ kind: 'dusty', target: 1 }), 'Rescatar un libro olvidado')
    assert.equal(challengeTitle({ kind: 'authors', target: 3 }), 'Conocer a 3 autores nuevos')
    assert.equal(challengeTitle({ kind: 'long', target: 1 }), 'Leer un libro de 600 páginas o más')
    assert.equal(progressText({ kind: 'long' }, { done: 0, target: 1 }), '0 de 1 libro')
  })
})

describe('createChallenges', () => {
  const rows: Record<string, string> = {}
  const store = () =>
    createSettingsStore({ loadAll: async () => ({ ...rows }), set: async (key, value) => void (rows[key] = value), remove: async (key) => void delete rows[key] })

  it('keeps them, changes the target without losing the day, and merges the newer', async () => {
    let now = 100
    const settings = store()
    const challenges = createChallenges(settings, () => (now += 1))
    const first = challenges.add({ kind: 'authors', target: 3 }, 2027)
    challenges.change(first.id, { kind: 'authors', target: 4 })
    assert.deepEqual(challenges.get(first.id), { ...first, target: 4, updatedAt: 102 })
    assert.equal(challenges.merge([first]), 0)
    assert.equal(challenges.merge([{ ...first, kind: 'authors', target: 9, updatedAt: 500 }, { ...first, id: 'other' }]), 2)
    challenges.remove('other')
    await settings.flush()
    const again = store()
    await again.load()
    assert.deepEqual(createChallenges(again).all().map((c) => c.kind === 'authors' && c.target), [9])
  })
})
