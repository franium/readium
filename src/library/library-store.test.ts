import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book, BookInfo } from './book.ts'
import { createLibraryStore, type LibraryPort } from './library-store.ts'

const info: BookInfo = { id: 'v1', title: 'Dune', authors: ['Frank Herbert'], coverUrl: null, publishedYear: 1965, pageCount: 600, description: null }

function fakePort(initial: Book[] = []): LibraryPort & { rows: Map<string, Book> } {
  const rows = new Map(initial.map((b) => [b.id, b]))
  return {
    rows,
    loadAll: async () => [...rows.values()],
    save: async (book) => {
      rows.set(book.id, book)
    },
    remove: async (id) => {
      rows.delete(id)
    },
  }
}

describe('createLibraryStore', () => {
  it('loads persisted books', async () => {
    const port = fakePort()
    const first = createLibraryStore(port, () => 1)
    await first.load()
    first.add(info, 'want')
    await first.flush()

    const second = createLibraryStore(port, () => 2)
    await second.load()
    assert.equal(second.getSnapshot().length, 1)
    assert.equal(second.get('v1')?.title, 'Dune')
  })

  it('updates memory synchronously and notifies subscribers before persisting', () => {
    const port = fakePort()
    const store = createLibraryStore(port, () => 1)
    let notified = 0
    store.subscribe(() => notified++)
    store.add(info, 'reading')
    assert.equal(store.get('v1')?.shelf, 'reading')
    assert.equal(notified, 1)
  })

  it('moves, rates and removes books and persists each change', async () => {
    const port = fakePort()
    const store = createLibraryStore(port, () => 5)
    store.add(info, 'want')
    store.move('v1', 'read')
    store.rate('v1', 5)
    await store.flush()
    assert.equal(port.rows.get('v1')?.shelf, 'read')
    assert.equal(port.rows.get('v1')?.rating, 5)

    const removed = store.remove('v1')
    await store.flush()
    assert.equal(store.get('v1'), undefined)
    assert.equal(port.rows.has('v1'), false)
    assert.equal(removed?.id, 'v1')
  })

  it('restores a removed book (undo)', async () => {
    const port = fakePort()
    const store = createLibraryStore(port, () => 5)
    store.add(info, 'read')
    store.rate('v1', 3)
    const removed = store.remove('v1')
    store.restore(removed!)
    await store.flush()
    assert.equal(port.rows.get('v1')?.rating, 3)
  })

  it('adding a book already in the library keeps it and its rating', () => {
    const store = createLibraryStore(fakePort(), () => 1)
    store.add(info, 'read')
    store.rate('v1', 4)
    store.add(info, 'want')
    assert.equal(store.get('v1')?.shelf, 'read')
    assert.equal(store.get('v1')?.rating, 4)
  })

  it('ignores actions on unknown books', () => {
    const store = createLibraryStore(fakePort(), () => 1)
    store.move('nope', 'read')
    store.rate('nope', 3)
    assert.equal(store.remove('nope'), undefined)
    assert.equal(store.getSnapshot().length, 0)
  })

  it('keeps the snapshot reference stable when nothing changes', () => {
    const store = createLibraryStore(fakePort(), () => 1)
    store.add(info, 'want')
    const before = store.getSnapshot()
    store.move('v1', 'want')
    assert.equal(store.getSnapshot(), before)
  })
})

describe('reading dates in the store', () => {
  it('persists edited start and finish dates', async () => {
    const port = fakePort()
    const store = createLibraryStore(port, () => Date.UTC(2026, 11, 4, 12))
    store.add(info, 'reading')
    store.setStartedAt('v1', Date.UTC(2026, 10, 20, 12))
    store.move('v1', 'read')
    store.setFinishedAt('v1', Date.UTC(2026, 11, 1, 12))
    await store.flush()
    assert.equal(port.rows.get('v1')?.startedAt, Date.UTC(2026, 10, 20, 12))
    assert.equal(port.rows.get('v1')?.finishedAt, Date.UTC(2026, 11, 1, 12))
  })

  it('ignores date changes on unknown books', () => {
    const store = createLibraryStore(fakePort(), () => 1)
    store.setStartedAt('nope', 0)
    store.setFinishedAt('nope', 0)
    assert.equal(store.getSnapshot().length, 0)
  })
})
