import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { createLibraryStore } from './library-store.ts'
import type { Series } from './series.ts'
import { createSelection } from './selection.ts'

const port = { loadAll: async () => [], save: async () => {}, saveMany: async () => {}, remove: async () => {} }

function setup(...books: { id: string; title?: string; series?: Series | null; topics?: Book['topics'] }[]) {
  let now = 100
  const library = createLibraryStore(port, () => (now += 1))
  for (const { id, title = id, ...extra } of books) {
    const info = { id, title, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }
    library.restore({ ...newBook(info, 'read', 1), ...extra })
  }
  const series = () => library.getSnapshot().map((b) => [b.id, b.series?.name ?? null, b.series?.position ?? null])
  return { library, series }
}

describe('removeSeries', () => {
  it('takes its books out for good, and gives them back on undo', () => {
    const { library } = setup({ id: 'a', series: { name: 'Saga', position: 1 } }, { id: 'b', series: { name: 'SAGA', position: 2 } }, { id: 'c', series: { name: 'Otra', position: 1 } })
    const start = library.getSnapshot()
    const before = library.removeSeries('saga')
    assert.deepEqual(before.map((b) => b.id), ['a', 'b'])
    library.classify('a', { series: { name: 'Saga', position: 1 }, topics: [] })
    assert.deepEqual(['a', 'b', 'c'].map((id) => library.get(id)?.series?.name ?? null), [null, null, 'Otra'])
    library.restoreMany(before)
    assert.deepEqual(library.getSnapshot(), start)
  })
})

describe('assignSeries', () => {
  it('puts the books in a new series, keeping the numbers their titles give', () => {
    const { library, series } = setup({ id: 'a', title: 'Saga, Tomo 4' }, { id: 'b' }, { id: 'c' })
    library.assignSeries(['a', 'b'], ' Saga ', { numbered: false })
    assert.deepEqual(series(), [['a', 'Saga', 4], ['b', 'Saga', null], ['c', null, null]])
  })
  it('joins a series already here: its name, its key, and the numbers already set', () => {
    const { library, series } = setup({ id: 'a', series: { name: 'Geralt', position: 1, key: 'K' } }, { id: 'b' }, { id: 'c', series: { name: 'Otra', position: 9 } })
    library.assignSeries(['a', 'b', 'c'], 'GERALT', { numbered: false })
    assert.deepEqual(series(), [['a', 'Geralt', 1], ['b', 'Geralt', null], ['c', 'Geralt', null]])
    assert.equal(library.get('b')?.series?.key, 'K')
  })
  it('numbers in the order chosen, after the volumes already there', () => {
    const { library, series } = setup({ id: 'a', series: { name: 'S', position: 2 } }, { id: 'b' }, { id: 'c' })
    library.assignSeries(['c', 'b'], 'S', { numbered: true })
    assert.deepEqual(series(), [['a', 'S', 2], ['b', 'S', 4], ['c', 'S', 3]])
  })
  it('returns the books as they were, to undo it, leaving out those it did not change', () => {
    const { library } = setup({ id: 'a', series: { name: 'S', position: 1 } }, { id: 'b' })
    const before = library.getSnapshot()
    const changed = library.assignSeries(['a', 'b', 'gone'], 'S', { numbered: false })
    assert.deepEqual(changed.map((b) => b.id), ['b'])
    library.restoreMany(changed)
    assert.deepEqual(library.getSnapshot(), before)
  })
})

describe('reorderSeries', () => {
  const S = (position: number | null): Series => ({ name: 'S', position })
  it('hands the numbers the series has to its books in the new order, gaps included', () => {
    const { library, series } = setup({ id: 'a', series: S(1) }, { id: 'b', series: S(3) }, { id: 'c', series: S(5) })
    library.reorderSeries(['c', 'a', 'b'])
    assert.deepEqual(series(), [['a', 'S', 3], ['b', 'S', 5], ['c', 'S', 1]])
  })
  it('gives books without a number, or with a repeated one, the lowest free numbers', () => {
    const { library, series } = setup({ id: 'a', series: S(1) }, { id: 'b', series: S(1) }, { id: 'c', series: S(5) }, { id: 'd', series: S(null) })
    library.reorderSeries(['a', 'd', 'b', 'c'])
    assert.deepEqual(series(), [['a', 'S', 1], ['b', 'S', 3], ['c', 'S', 5], ['d', 'S', 2]])
  })
  it('keeps the key of each book and leaves out those without a series', () => {
    const { library, series } = setup({ id: 'a', series: { ...S(1), key: 'K' } }, { id: 'b', series: S(2) }, { id: 'c', series: null })
    library.reorderSeries(['b', 'c', 'a', 'gone'])
    assert.deepEqual(series(), [['a', 'S', 2], ['b', 'S', 1], ['c', null, null]])
    assert.equal(library.get('a')?.series?.key, 'K')
  })
  it('returns the books as they were, to undo it, and nothing when the order is the same', () => {
    const { library } = setup({ id: 'a', series: S(1) }, { id: 'b', series: S(2) }, { id: 'c', series: S(3) })
    const before = library.getSnapshot()
    assert.deepEqual(library.reorderSeries(['a', 'b', 'c']), [])
    const changed = library.reorderSeries(['b', 'a', 'c'])
    assert.deepEqual(changed.map((b) => b.id), ['b', 'a'])
    library.restoreMany(changed)
    assert.deepEqual(library.getSnapshot(), before)
  })
})

describe('assignTopics', () => {
  it('adds and removes topics without touching the others of each book', () => {
    const { library } = setup({ id: 'a', topics: ['fantasy', 'horror'] }, { id: 'b' }, { id: 'c', topics: ['scifi'] })
    const changed = library.assignTopics(['a', 'b', 'c'], { add: ['scifi'], remove: ['horror'] })
    assert.deepEqual(library.getSnapshot().map((b) => b.topics), [['fantasy', 'scifi'], ['scifi'], ['scifi']])
    assert.deepEqual(changed.map((b) => b.id), ['a', 'b'])
  })
})

describe('removeMany', () => {
  it('removes the books, also from storage, and returns them as they were to undo it', async () => {
    const rows = new Map<string, Book>()
    const library = createLibraryStore({
      loadAll: async () => [...rows.values()],
      save: async (book) => void rows.set(book.id, book),
      saveMany: async (books) => books.forEach((book) => rows.set(book.id, book)),
      remove: async (id) => void rows.delete(id),
    })
    for (const id of ['a', 'b', 'c']) {
      const info = { id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }
      library.restore(newBook(info, 'read', 1))
    }
    const before = library.getSnapshot()
    let renders = 0
    library.subscribe(() => (renders += 1))

    const removed = library.removeMany(['a', 'c', 'gone'])
    await library.flush()
    assert.deepEqual(library.getSnapshot().map((b) => b.id), ['b'])
    assert.deepEqual([...rows.keys()], ['b'])
    assert.equal(renders, 1)

    library.restoreMany(removed)
    await library.flush()
    const byId = (books: readonly Book[]) => [...books].sort((x, y) => x.id.localeCompare(y.id))
    assert.deepEqual(byId(library.getSnapshot()), byId(before))
    assert.deepEqual([...rows.keys()].sort(), ['a', 'b', 'c'])
  })
})

describe('selection', () => {
  it('keeps the order in which books were ticked', () => {
    const selection = createSelection()
    assert.equal(selection.get(), null)
    selection.start('b')
    selection.toggle('a')
    selection.toggle('b')
    selection.add(['a', 'c', 'b'])
    assert.deepEqual(selection.get(), ['a', 'c', 'b'])
    selection.clear()
    assert.equal(selection.get(), null)
  })
  it('can start empty, and stays on after unticking the last one', () => {
    const selection = createSelection()
    selection.start()
    selection.toggle('a')
    selection.toggle('a')
    assert.deepEqual(selection.get(), [])
  })
})
