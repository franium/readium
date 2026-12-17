import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { seriesFromTitle, seriesGroups, seriesId, seriesProgress, withCatalogFacts, type Series } from './series.ts'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 17, 12).getTime()

function book(id: string, series: Series | null | undefined, extra: Partial<Book> = {}): Book {
  const info = { id, title: id, authors: ['A'], coverUrl: null, publishedYear: null, pageCount: null, description: null }
  return { ...newBook(info, 'want', 1), ...(series !== undefined && { series }), ...extra }
}
const vol = (position: number | null, name = 'Saga', key?: string): Series => ({ name, position, ...(key && { key }) })
const read = { shelf: 'read', finishedAt: NOW - DAY } as const

describe('seriesFromTitle', () => {
  it('reads the series Goodreads appends', () => {
    assert.deepEqual(seriesFromTitle('Dune (Dune, #1)'), { name: 'Dune', position: 1 })
    assert.deepEqual(seriesFromTitle('El imperio final (Nacidos de la bruma #1)'), { name: 'Nacidos de la bruma', position: 1 })
    assert.deepEqual(seriesFromTitle('X (Uno, #2.5; Otro, #7)'), { name: 'Uno', position: 2.5 })
  })
  it('ignores other brackets', () => {
    assert.equal(seriesFromTitle('Dune (edición ilustrada)'), null)
    assert.equal(seriesFromTitle('Dune'), null)
  })
})

describe('seriesGroups', () => {
  it('groups by name ignoring case and accents, in reading order, unnumbered last', () => {
    const groups = seriesGroups([book('c', vol(null)), book('b', vol(2, 'SAGÁ')), book('a', vol(1)), book('z', null), book('y', undefined)])
    assert.deepEqual(groups.map((g) => [g.id, g.books.map((b) => b.id)]), [['saga', ['a', 'b', 'c']]])
  })
})

describe('seriesProgress', () => {
  const next = (books: Book[]) => seriesProgress(books, NOW).map((p) => [p.name, p.position, p.next?.id ?? null, p.key ?? null])

  it('offers the following volume waiting on the shelf', () => {
    assert.deepEqual(next([book('a', vol(1), read), book('b', vol(2)), book('c', vol(3))]), [['Saga', 1, 'b', null]])
  })
  it('asks for a volume that is not in the library only when it can be looked up', () => {
    assert.deepEqual(next([book('a', vol(1, 'Saga', 'K'), read), book('c', vol(3))]), [['Saga', 1, null, 'K']])
    assert.deepEqual(next([book('a', vol(1), read)]), [])
  })
  it('stays quiet while one is being read, after leaving the next one, and for old or undated readings', () => {
    assert.deepEqual(next([book('a', vol(1), read), book('b', vol(2), { shelf: 'reading' })]), [])
    assert.deepEqual(next([book('a', vol(1), read), book('b', vol(2), { shelf: 'dropped' })]), [])
    assert.deepEqual(next([book('a', vol(1), { shelf: 'read', finishedAt: NOW - 400 * DAY }), book('b', vol(2))]), [])
    assert.deepEqual(next([book('a', vol(1), { shelf: 'read', finishedAt: null }), book('b', vol(2))]), [])
  })
  it('goes by the furthest volume read, most recent series first', () => {
    const books = [
      book('a', vol(1), read),
      book('b', vol(2), { shelf: 'read', finishedAt: NOW - 3 * DAY }),
      book('c', vol(3)),
      book('x', vol(1, 'Otra'), { shelf: 'read', finishedAt: NOW - 2 * DAY }),
      book('y', vol(2, 'Otra')),
    ]
    assert.deepEqual(next(books), [['Otra', 1, 'y', null], ['Saga', 2, 'c', null]])
  })
})

describe('withCatalogFacts', () => {
  const facts = { series: vol(2, 'The Saga', 'K'), topics: ['fantasy' as const] }

  it('fills what is unknown without counting as an edit', () => {
    const before = book('a', undefined)
    assert.deepEqual(withCatalogFacts(before, facts, [], 50), { ...before, ...facts, cataloguedAt: 50 })
  })
  it('never replaces what the reader chose, "none" included', () => {
    const mine = { ...book('a', null), topics: [] }
    const after = withCatalogFacts(mine, facts, [], 50)
    assert.equal(after.series, null)
    assert.deepEqual(after.topics, [])
  })
  it('leaves unknowns open when the catalogue says nothing', () => {
    const after = withCatalogFacts(book('a', undefined), { series: null, topics: [] }, [], 50)
    assert.equal('series' in after || 'topics' in after, false)
    assert.equal(after.cataloguedAt, 50)
  })
  it('keeps the name the series already has in the library, and prefers the one in the title', () => {
    const renamed = book('b', vol(1, 'La saga', 'K'))
    assert.equal(withCatalogFacts(book('a', undefined), facts, [renamed], 50).series?.name, 'La saga')
    const titled = book('a', undefined, { title: 'A (Mi saga, #4)' })
    assert.deepEqual(withCatalogFacts(titled, facts, [], 50).series, { name: 'Mi saga', position: 4, key: 'K' })
  })
  it('gives every series an id that ignores how it is written', () => assert.equal(seriesId(' Canción de Hielo '), 'cancion de hielo'))
})
