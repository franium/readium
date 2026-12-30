import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { createLibraryStore } from './library-store.ts'
import { adoptNumbering, cataloguePlace, numberedFacts, numberingFromOne, numberSeries, ownPlace, storedNumbering, type CatalogueVolume, type OwnedVolume } from './series-numbering.ts'

const vol = (position: number, year: number | null, titles: string[], pages: number | null = 350): CatalogueVolume => ({ position, year, pages, titles, isbns: [] })
/** The numbers are those of the English catalogues; the rest of the saga is left out. */
const WITCHER = [
  vol(0.3, 1988, ['A Road with No Return'], 40),
  vol(0.5, 1993, ['The Last Wish', 'El último deseo']),
  vol(0.6, 2013, ['Season of Storms', 'Estación de tormentas']),
  vol(0.75, 1992, ['Sword of Destiny', 'La espada del destino']),
  vol(1, 1994, ['Blood of Elves', 'La sangre de los elfos']),
  vol(2, 1995, ['Time of Contempt', 'Tiempo de odio']),
]
const FROM_ONE = [[0.5, 1], [0.75, 2], [1, 3], [2, 4], [0.6, 5]]
const own = (position: number | null, title: string): OwnedVolume => ({ position, title, isbn: null, authors: ['Andrzej Sapkowski'] })

describe('numbering a series from 1', () => {
  it('counts the books before the first volume, and leaves the prequel written later for the end', () => {
    assert.deepEqual(numberingFromOne(WITCHER), FROM_ONE)
  })
  it('leaves alone the series that only have stories, a volume 0 or later prequels before the first', () => {
    const first = vol(1, 2000, ['One'])
    for (const before of [vol(0.5, 1999, ['Story'], 60), vol(0.5, 1999, ['Unknown'], null), vol(0.5, null, ['No year']), vol(0, 1999, ['Zero']), vol(0.5, 2005, ['Prequel'])]) {
      assert.equal(numberingFromOne([before, first]), null, before.titles[0])
    }
    assert.equal(numberingFromOne([vol(0.5, 1999, ['Before']), vol(1, null, ['One'])]), null)
  })
  it('goes there and back, with the stories in between and the volumes to come', () => {
    const numbering = numberingFromOne(WITCHER)
    for (const [catalogue, mine] of [...FROM_ONE, [1.5, 3.5], [7, 9]] as [number, number][]) {
      assert.equal(ownPlace(numbering, catalogue), mine)
      assert.equal(cataloguePlace(numbering, mine), catalogue)
    }
    assert.deepEqual([ownPlace(null, 0.5), cataloguePlace(null, 3)], [0.5, 3])
  })
})

describe('moving the books of the reader', () => {
  const places = (...books: OwnedVolume[]) => numberSeries(books, WITCHER, null)
  it('moves the ones with the number of the catalogue', () => {
    assert.deepEqual(places(own(0.5, 'El último deseo'), own(1, 'La sangre de los elfos'), own(null, 'Otro')).places, [1, 3, null])
    // An edition nobody lists: the 0.5 next to it says whose numbers these are.
    assert.deepEqual(places(own(0.5, 'El último deseo'), own(2, 'Edición rara')).places, [1, 4])
  })
  it('keeps the number chosen by hand, and the one in the title', () => {
    assert.deepEqual(places(own(1, 'El último deseo')).places, [1])
    assert.deepEqual(places(own(0.75, 'La espada del destino'), own(3, 'Edición rara (Geralt de Rivia 3)')).places, [2, 3])
  })
  it('does nothing when it cannot tell whose numbers they are', () => {
    assert.deepEqual(places(own(1, 'Edición rara')), { numbering: null, places: [1] })
  })
  it('moves nothing again once in use', () => {
    const used = numberingFromOne(WITCHER)
    assert.deepEqual(numberSeries([own(1, 'La sangre de los elfos')], WITCHER, used), { numbering: used, places: [1] })
  })
  it('remembers it, renumbers the library without counting as an edit, and numbers what comes after', () => {
    const texts = new Map([['series:next:K:2', 'x'], ['series:next:J:2', 'x'], ['series:hidden:geralt:1', '1']])
    const settings = {
      text: (key: string) => texts.get(key) ?? null,
      setText: (key: string, value: string) => void texts.set(key, value),
      clear: (key: string) => void texts.delete(key),
      keysWithPrefix: (prefix: string) => [...texts.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)),
    }
    const saved: Book[] = []
    const store = createLibraryStore({ loadAll: async () => [], save: async (b) => void saved.push(b), saveMany: async (b) => void saved.push(...b), remove: async () => {} }, () => 50)
    for (const [id, position] of [['a', 0.5], ['b', 7]] as const) {
      store.restore({ ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'read', 1), series: { name: 'Geralt', position, key: 'K' } })
    }
    const group = { id: 'geralt', key: 'K' }
    adoptNumbering(store, settings, group, numberingFromOne(WITCHER)!, [{ id: 'a', from: 0.5, to: 1 }, { id: 'b', from: 1, to: 3 }])
    assert.deepEqual([store.get('a')?.series?.position, store.get('a')?.updatedAt], [1, 1])
    assert.equal(store.get('b')?.series?.position, 7, 'changed by the reader meanwhile')
    assert.deepEqual([...texts.keys()], ['series:next:J:2', 'series:from-one:K'])
    assert.deepEqual(storedNumbering(settings, group), FROM_ONE)
    assert.equal(numberedFacts(settings, { series: { name: 'The Witcher', position: 1, key: 'K' }, topics: [] }).series?.position, 3)
    assert.equal(numberedFacts(settings, { series: { name: 'Dune', position: 1, key: 'D' }, topics: [] }).series?.position, 1)
  })
})
