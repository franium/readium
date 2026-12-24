import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { bareTitle, CATALOG_VERSION, positionChoices, respelledSeries, seriesFromTitle, seriesGroups, seriesId, seriesProgress, seriesStage, titleParts, withCatalogFacts, type Series } from './series.ts'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 17, 12).getTime()

function book(id: string, series: Series | null | undefined, extra: Partial<Book> = {}): Book {
  const info = { id, title: id, authors: ['A'], coverUrl: null, publishedYear: null, pageCount: null, description: null }
  return { ...newBook(info, 'want', 1), ...(series !== undefined && { series }), ...extra }
}
const vol = (position: number | null, name = 'Saga', key?: string): Series => ({ name, position, ...(key && { key }) })
const read = { shelf: 'read', finishedAt: NOW - DAY } as const

describe('positionChoices', () => {
  it('offers the first five volumes, also with no number yet', () => {
    for (const position of [null, 0, 1, 2.5, 5]) assert.deepEqual(positionChoices(position), [1, 2, 3, 4, 5])
  })
  it('offers the five around a later volume, the same ones for each of them', () => {
    for (const position of [6, 7.5, 10]) assert.deepEqual(positionChoices(position), [6, 7, 8, 9, 10])
    assert.deepEqual(positionChoices(11), [11, 12, 13, 14, 15])
  })
})

describe('seriesFromTitle', () => {
  it('reads the series Goodreads appends', () => {
    assert.deepEqual(seriesFromTitle('Dune (Dune, #1)'), { name: 'Dune', position: 1 })
    assert.deepEqual(seriesFromTitle('El imperio final (Nacidos de la bruma #1)'), { name: 'Nacidos de la bruma', position: 1 })
    assert.deepEqual(seriesFromTitle('X (Uno, #2.5; Otro, #7)'), { name: 'Uno', position: 2.5 })
  })
  it('reads the one some Spanish editions print after the title', () => {
    const title = 'Tormenta de Espadas. Canción de Hielo y Fuego 3.'
    assert.deepEqual(seriesFromTitle(title), { name: 'Canción de Hielo y Fuego', position: 3 })
    assert.equal(bareTitle(title), 'Tormenta de Espadas')
    assert.equal(seriesFromTitle('St. Mary 2'), null)
  })
  it('reads the one others print before it', () => {
    for (const title of ['Nacidos de la bruma 1: El imperio final', 'Nacidos de la bruma 1. El imperio final']) {
      assert.deepEqual(seriesFromTitle(title), { name: 'Nacidos de la bruma', position: 1 })
      assert.equal(bareTitle(title), 'El imperio final')
    }
    assert.equal(seriesFromTitle('Apolo 13: La odisea'), null)
    assert.equal(seriesFromTitle('Nacidos de la bruma: El imperio final'), null)
  })
  it('parts a title that joins several', () => {
    assert.deepEqual(titleParts('Nacidos de la Bruma: El imperio final / Mistborn:The Final Empire'), {
      own: ['El imperio final', 'The Final Empire'],
      leading: ['Nacidos de la Bruma', 'Mistborn'],
    })
    assert.deepEqual(titleParts('El imperio final'), { own: [], leading: [] })
  })
  it('leaves volume numbers out of the title to look up', () => {
    for (const title of ['Tokyo Ghoul, Tome 1', 'Tokyo Ghoul Vol. 12', 'Tokyo Ghoul, Tomo 3', 'Tokyo Ghoul - Volumen 4']) {
      assert.equal(bareTitle(title), 'Tokyo Ghoul')
    }
    assert.equal(bareTitle('1984'), '1984')
    assert.equal(bareTitle('Catch 22'), 'Catch 22')
  })
  it('reads the series Google Books puts in brackets without "#"', () => {
    const title = 'El camino de los reyes (El Archivo de las Tormentas 1)'
    assert.deepEqual(seriesFromTitle(title), { name: 'El Archivo de las Tormentas', position: 1 })
    assert.equal(bareTitle(title), 'El camino de los reyes')
    assert.deepEqual(seriesFromTitle('Palabras radiantes (El Archivo de las Tormentas, 2.5)'), { name: 'El Archivo de las Tormentas', position: 2.5 })
    assert.equal(seriesFromTitle('1984 (Edición 2020)'), null)
    assert.equal(seriesFromTitle('Dune (Dune 1)'), null)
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

describe('respelledSeries', () => {
  const inSeries = (id: string, series: Series | null): Book => ({
    ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'want', 1),
    series,
  })
  const poter = inSeries('1', { name: 'Harry Poter', position: 3, key: 'OL1S' })

  it('keeps the number when the name is corrected', () => {
    assert.deepEqual(respelledSeries([poter], poter, ' Harry Potter '), { name: 'Harry Potter', position: 3 })
  })
  it('keeps the catalogue key when only the case changes', () => {
    assert.deepEqual(respelledSeries([poter], poter, 'harry poter'), { name: 'harry poter', position: 3, key: 'OL1S' })
  })
  it('leaves joining the series of another book, or a first one, to the library', () => {
    const other = inSeries('2', { name: 'Harry Potter', position: 1 })
    assert.equal(respelledSeries([poter, other], poter, 'Harry Potter'), null)
    const loose = inSeries('3', null)
    assert.equal(respelledSeries([loose], loose, 'Harry Potter'), null)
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
  it('says which book it follows by its own title, without the series in it', () => {
    const shining = book('a', vol(1, 'The Shining'), { ...read, title: 'El resplandor (The Shining #1)' })
    assert.deepEqual(seriesProgress([shining, book('b', vol(2, 'The Shining'))], NOW).map((p) => p.after), ['El resplandor'])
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
    assert.deepEqual(withCatalogFacts(before, facts, []), { ...before, ...facts, catalogVersion: CATALOG_VERSION })
  })
  it('never replaces what the reader chose, "none" included', () => {
    const mine = { ...book('a', null), topics: [] }
    const after = withCatalogFacts(mine, facts, [])
    assert.equal(after.series, null)
    assert.deepEqual(after.topics, [])
  })
  it('leaves unknowns open when the catalogue says nothing', () => {
    const after = withCatalogFacts(book('a', undefined), { series: null, topics: [] }, [])
    assert.equal('series' in after || 'topics' in after, false)
    assert.equal(after.catalogVersion, CATALOG_VERSION)
  })
  it('keeps the name the series already has in the library, and prefers the one in the title', () => {
    const renamed = book('b', vol(1, 'La saga', 'K'))
    assert.equal(withCatalogFacts(book('a', undefined), facts, [renamed]).series?.name, 'La saga')
    const titled = book('a', undefined, { title: 'A (Mi saga, #4)' })
    assert.deepEqual(withCatalogFacts(titled, facts, []).series, { name: 'Mi saga', position: 4, key: 'K' })
  })
  it("gives a known series Open Library's id when it is the same one", () => {
    assert.deepEqual(withCatalogFacts(book('a', vol(2, 'Mi saga')), facts, []).series, { name: 'Mi saga', position: 2, key: 'K' })
    assert.deepEqual(withCatalogFacts(book('a', vol(5, 'The saga')), facts, []).series, { name: 'The saga', position: 5, key: 'K' })
    assert.deepEqual(withCatalogFacts(book('a', vol(5, 'Otra')), facts, []).series, vol(5, 'Otra'))
    assert.deepEqual(withCatalogFacts(book('a', vol(2, 'Mi saga', 'J')), facts, []).series, vol(2, 'Mi saga', 'J'))
  })
  it('makes a series of numbered volumes, unless they are parts of a book that belongs to one', () => {
    const none = { series: null, topics: [] }
    const manga = book('a', undefined, { title: 'Tokyo Ghoul, Tome 2' })
    assert.deepEqual(withCatalogFacts(manga, none, []).series, { name: 'Tokyo Ghoul', position: 2 })
    // The catalogue may answer with the first volume: the number on this one is right.
    const first = { series: vol(1, 'Tokyo Ghoul', 'T'), topics: [] }
    assert.deepEqual(withCatalogFacts(manga, first, []).series, { name: 'Tokyo Ghoul', position: 2, key: 'T' })
    const half = book('b', undefined, { title: 'La dama del lago, Vol. 2' })
    assert.deepEqual(withCatalogFacts(half, { series: vol(5, 'The Witcher', 'W'), topics: [] }, []).series, { name: 'The Witcher', position: 5, key: 'W' })
  })
  it('gives every series an id that ignores how it is written', () => assert.equal(seriesId(' Canción de Hielo '), 'cancion de hielo'))
})

describe('seriesStage', () => {
  const stage = (...books: Book[]) => seriesStage({ books })
  it('waits only with a single book not read yet', () => {
    assert.equal(stage(book('a', vol(1))), 'waiting')
    assert.equal(stage(book('a', vol(1)), book('b', vol(2))), 'following')
    for (const shelf of ['reading', 'dropped'] as const) assert.equal(stage(book('a', vol(1), { shelf })), 'following')
    assert.equal(stage(book('a', vol(1), { pastReads: [{ startedAt: null, finishedAt: 1 }] })), 'following')
  })
  it('is up to date with all its books read, until another comes', () => {
    assert.equal(stage(book('a', vol(1), read), book('b', vol(2), read)), 'upToDate')
    assert.equal(stage(book('a', vol(1), read), book('b', vol(2), read), book('c', vol(3))), 'following')
  })
})
