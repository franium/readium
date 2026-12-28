import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book, BookInfo } from './book.ts'
import { createLibraryStore, type LibraryPort } from './library-store.ts'

const info: BookInfo = { id: 'v1', title: 'Dune', authors: ['Frank Herbert'], coverUrl: null, publishedYear: 1965, pageCount: 600, description: null }

function fakePort(initial: Book[] = []): LibraryPort & { rows: Map<string, Book>; batches: number } {
  const rows = new Map(initial.map((b) => [b.id, b]))
  const port = {
    rows,
    batches: 0,
    saveMany: async (books: Book[]) => {
      port.batches += 1
      for (const book of books) rows.set(book.id, book)
    },
    loadAll: async () => [...rows.values()],
    save: async (book: Book) => {
      rows.set(book.id, book)
    },
    remove: async (id: string) => {
      rows.delete(id)
    },
  }
  return port
}

describe('createLibraryStore', () => {
  it('adds the volumes of a series in one write, leaving alone the ones already here', async () => {
    const port = fakePort()
    const store = createLibraryStore(port, () => 1)
    store.add(info, 'read')
    const volume = (id: string, position: number) => ({ position, book: { ...info, id, title: id } })
    const added = store.addVolumes([volume('v1', 1), volume('v2', 2), volume('v3', 3), volume('v3', 3)], { name: 'Dune', key: 'K' })
    await store.flush()
    assert.deepEqual(added, ['v2', 'v3'])
    assert.equal(port.batches, 1)
    assert.equal(store.get('v1')?.shelf, 'read')
    assert.deepEqual([store.get('v3')?.shelf, store.get('v3')?.series], ['want', { name: 'Dune', position: 3, key: 'K' }])
    store.removeMany(added)
    assert.equal(store.getSnapshot().length, 1)
  })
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

describe('merge', () => {
  const base: Book = {
    ...info,
    shelf: 'read',
    currentPage: null,
    notes: null,
    rating: 3,
    addedAt: 1,
    updatedAt: 10,
    startedAt: null,
    finishedAt: 5,
    pastReads: [],
    isbn: null,
  }

  it('adds new books, replaces older ones, keeps newer local ones and persists in one batch', async () => {
    const port = fakePort([base, { ...base, id: 'keep', updatedAt: 50 }])
    const store = createLibraryStore(port, () => 100)
    await store.load()
    const result = store.merge([
      { ...base, id: 'new' },
      { ...base, rating: 5, updatedAt: 20 },
      { ...base, id: 'keep', rating: 1, updatedAt: 40 },
    ])
    await store.flush()
    assert.deepEqual(result, { added: 1, updated: 1, unchanged: 1 })
    assert.equal(port.rows.get('v1')?.rating, 5)
    assert.equal(port.rows.get('keep')?.rating, 3)
    assert.ok(port.rows.has('new'))
    assert.equal(port.batches, 1)
  })

  it('never removes books missing from the incoming list', async () => {
    const port = fakePort([base])
    const store = createLibraryStore(port, () => 100)
    await store.load()
    store.merge([])
    await store.flush()
    assert.ok(store.get('v1'))
    assert.equal(port.batches, 0)
  })
})

describe('progress and notes in the store', () => {
  it('saves the current page and notes, and persists them', async () => {
    const port = fakePort()
    const store = createLibraryStore(port, () => 5)
    store.add(info, 'reading')
    store.setCurrentPage('v1', 42)
    store.setNotes('v1', 'Muy bueno')
    await store.flush()
    assert.equal(store.get('v1')?.currentPage, 42)
    assert.equal(port.rows.get('v1')?.notes, 'Muy bueno')
  })

  it('loads books saved before progress and notes existed with empty values', async () => {
    const { currentPage: _p, notes: _n, ...old } = { ...info, shelf: 'want', rating: null, addedAt: 1, updatedAt: 1, startedAt: null, finishedAt: null, currentPage: null, notes: null } as Book
    const store = createLibraryStore(fakePort([old as Book]), () => 2)
    await store.load()
    assert.equal(store.get('v1')?.currentPage, null)
    assert.equal(store.get('v1')?.notes, null)
  })

  it('fills missing catalogue details without touching updatedAt, and persists them', async () => {
    const port = fakePort()
    const store = createLibraryStore(port, () => 1)
    store.add(info, 'want')
    const before = store.get('v1')
    assert.equal(store.fillDetails('v1', { ...info, description: 'Arrakis.', coverUrl: 'c.jpg', pageCount: 999 }), true)
    const after = store.get('v1')
    assert.equal(after?.description, 'Arrakis.')
    assert.equal(after?.coverUrl, 'c.jpg')
    assert.equal(after?.pageCount, 600)
    assert.equal(after?.updatedAt, before?.updatedAt)
    await store.flush()
    assert.equal(port.rows.get('v1')?.description, 'Arrakis.')
    assert.equal(store.fillDetails('v1', { ...info, description: 'Other.' }), false)
  })
})

describe('undo and failed writes', () => {
  it('move returns the book as it was, and restore brings it back with its dates', () => {
    const store = createLibraryStore(fakePort(), () => 50)
    store.add(info, 'read')
    store.setFinishedAt('v1', 20)
    const before = store.move('v1', 'want')
    assert.equal(before?.finishedAt, 20)
    assert.equal(store.get('v1')?.finishedAt, null)
    store.restore(before!)
    assert.equal(store.get('v1')?.shelf, 'read')
    assert.equal(store.get('v1')?.finishedAt, 20)
    assert.equal(store.move('v1', 'read'), undefined)
  })

  it('reports failed writes and recovers everything with resaveAll', async () => {
    const port = fakePort()
    let failing = true
    const errors: unknown[] = []
    const flaky: LibraryPort = {
      ...port,
      save: async (book) => {
        if (failing) throw new Error('disk full')
        await port.save(book)
      },
      remove: async (id) => {
        if (failing) throw new Error('disk full')
        await port.remove(id)
      },
    }
    const store = createLibraryStore(flaky, () => 1, (error) => errors.push(error))
    store.add(info, 'want')
    store.add({ ...info, id: 'v2' }, 'want')
    await store.flush()
    failing = false
    await port.save(store.get('v2')!)
    failing = true
    store.remove('v2')
    await store.flush()
    assert.equal(errors.length, 3)
    assert.equal(port.rows.has('v1'), false)
    assert.equal(port.rows.has('v2'), true)

    failing = false
    await store.resaveAll()
    assert.equal(port.rows.has('v1'), true)
    assert.equal(port.rows.has('v2'), false)
  })

  it('does not delete a removed book that was restored before the retry', async () => {
    const port = fakePort()
    let failing = true
    const flaky: LibraryPort = {
      ...port,
      remove: async (id) => {
        if (failing) throw new Error('locked')
        await port.remove(id)
      },
    }
    const store = createLibraryStore(flaky, () => 1, () => {})
    store.add(info, 'want')
    const removed = store.remove('v1')!
    await store.flush()
    store.restore(removed)
    failing = false
    await store.resaveAll()
    assert.equal(port.rows.has('v1'), true)
  })
})

describe('markReadInYear', () => {
  const now = new Date(2026, 11, 17, 10).getTime()
  async function storeWith(books: Book[]) {
    const port = fakePort(books)
    const store = createLibraryStore(port, () => now)
    await store.load()
    return { port, store }
  }
  const seed = createLibraryStore(fakePort(), () => 1)
  seed.add(info, 'read')
  const read: Book = { ...seed.get('v1')!, finishedAt: null }

  it('dates many books at once, with one notification and one write', async () => {
    const { port, store } = await storeWith([read, { ...read, id: 'v2' }, { ...read, id: 'v3' }])
    let notified = 0
    store.subscribe(() => notified++)
    const before = store.markReadInYear(['v1', 'v2'], 2026)
    await store.flush()
    assert.deepEqual(before.map((b) => b.id), ['v1', 'v2'])
    assert.equal(notified, 1)
    assert.equal(port.batches, 1)
    assert.equal(new Date(port.rows.get('v2')!.finishedAt!).getFullYear(), 2026)
    assert.equal(port.rows.get('v3')!.finishedAt, null)
  })

  it('leaves dated, unread and unknown books alone', async () => {
    const dated = { ...read, id: 'v2', finishedAt: 5 }
    const want: Book = { ...read, id: 'v3', shelf: 'want' }
    const { port, store } = await storeWith([dated, want])
    assert.deepEqual(store.markReadInYear(['v2', 'v3', 'nope'], 2026), [])
    await store.flush()
    assert.equal(port.batches, 0)
    assert.deepEqual(store.get('v2'), dated)
  })

  it('undoes everything in one step', async () => {
    const { port, store } = await storeWith([read, { ...read, id: 'v2' }])
    const original = store.getSnapshot()
    store.restoreMany(store.markReadInYear(['v1', 'v2'], 2026))
    await store.flush()
    assert.deepEqual(store.getSnapshot(), original)
    assert.deepEqual([...port.rows.values()], original)
  })
})

describe('series and topics', () => {
  const info = { id: 'v1', title: 'Dune', authors: ['Frank Herbert'], coverUrl: null, publishedYear: null, pageCount: null, description: null }
  function setup() {
    let now = 100
    const store = createLibraryStore({ loadAll: async () => [], save: async () => {}, saveMany: async () => {}, remove: async () => {} }, () => (now += 1))
    store.add(info, 'read')
    store.add({ ...info, id: 'v2', title: 'Dune 2' }, 'want')
    return store
  }
  const facts = { series: { name: 'Dune', position: 1, key: 'K' }, topics: ['scifi' as const] }

  it('classifies without counting as an edit, and later edits win', () => {
    const store = setup()
    const before = store.get('v1')?.updatedAt
    store.classify('v1', facts)
    assert.deepEqual(store.get('v1')?.series, facts.series)
    assert.equal(store.get('v1')?.updatedAt, before)
    store.setTopics('v1', [])
    store.setSeries('v1', null)
    store.classify('v1', facts)
    assert.deepEqual([store.get('v1')?.series, store.get('v1')?.topics], [null, []])
    assert.ok((store.get('v1')?.updatedAt ?? 0) > (before ?? 0))
  })
  it('renames a series in all its books', () => {
    const store = setup()
    store.setSeries('v1', { name: 'Dune', position: 1 })
    store.setSeries('v2', { name: 'DUNE', position: 2 })
    store.renameSeries('dune', 'Crónicas de Dune')
    assert.deepEqual(store.getSnapshot().map((b) => [b.series?.name, b.series?.position]), [['Crónicas de Dune', 1], ['Crónicas de Dune', 2]])
  })
  it('keeps them when a newer copy from an import or an old backup does not know them', () => {
    const store = setup()
    const { ...plain } = store.get('v1')
    store.classify('v1', facts)
    store.add({ ...info, id: 'v3', title: 'Dune 3' }, 'reading')
    store.setCurrentPage('v3', 20)
    const { pageLog, ...unlogged } = store.get('v3') as Book
    store.merge([{ ...unlogged, updatedAt: 9999 }])
    assert.equal(pageLog?.length, 1)
    assert.deepEqual(store.get('v3')?.pageLog, pageLog)
    store.merge([{ ...(plain as Book), updatedAt: 9999, rating: 5 }])
    assert.equal(store.get('v1')?.rating, 5)
    assert.deepEqual([store.get('v1')?.series, store.get('v1')?.topics], [facts.series, facts.topics])
  })
})

describe('quotes', () => {
  it('adds, changes and removes them, and keeps them through a re-read and an old backup', () => {
    const store = createLibraryStore(fakePort(), () => 100)
    store.add(info, 'reading')
    const bare = store.get('v1') as Book
    store.saveQuote('v1', { id: 'a', text: '  Uno ', page: 3 })
    store.saveQuote('v1', { id: 'b', text: 'Dos', page: null })
    store.saveQuote('v1', { id: 'a', text: 'Uno más', page: 4 })
    assert.deepEqual(store.get('v1')?.quotes, [{ id: 'a', text: 'Uno más', page: 4 }, { id: 'b', text: 'Dos', page: null }])
    store.removeQuote('v1', 'a')
    store.saveQuote('v1', { id: 'a', text: 'Uno más', page: 4 }, 0)
    assert.deepEqual(store.get('v1')?.quotes?.map((q) => q.id), ['a', 'b'])
    store.move('v1', 'read')
    store.move('v1', 'reading')
    store.merge([{ ...bare, updatedAt: 9999 }])
    assert.equal(store.get('v1')?.quotes?.length, 2)
    store.removeQuote('v1', 'a')
    assert.deepEqual(store.get('v1')?.quotes?.map((q) => q.id), ['b'])
    assert.throws(() => store.saveQuote('v1', { id: 'c', text: ' ', page: null }), RangeError)
  })
  it('adds many at once, only the new ones, and takes them back', () => {
    const store = createLibraryStore(fakePort(), () => 100)
    store.add(info, 'reading')
    store.saveQuote('v1', { id: 'q100', text: '¿Quién anda ahí?', page: 3 })
    const added = store.addQuotes('v1', ['Quién anda ahí', 'Uno', 'Dos', 'uno.', ' '])
    assert.deepEqual(added, [{ id: 'q101', text: 'Uno', page: null }, { id: 'q102', text: 'Dos', page: null }])
    assert.deepEqual(store.get('v1')?.quotes?.map((q) => q.text), ['¿Quién anda ahí?', 'Uno', 'Dos'])
    assert.deepEqual(store.addQuotes('v1', ['Uno', 'Dos']), [])
    store.removeQuotes('v1', added.map(({ id }) => id))
    assert.deepEqual(store.get('v1')?.quotes?.map((q) => q.id), ['q100'])
    assert.deepEqual(store.addQuotes('nope', ['Uno']), [])
  })
})

describe('editDetails', () => {
  it('changes the book and nothing of its reading', () => {
    const store = createLibraryStore(fakePort(), () => 100)
    store.add(info, 'reading')
    store.setCurrentPage('v1', 50)
    const before = store.get('v1') as Book
    const details = { title: 'Dune I', authors: ['F. H.'], coverUrl: 'data:x', publishedYear: 1966, pageCount: 500, isbn: null }
    store.editDetails('v1', details)
    assert.deepEqual(store.get('v1'), { ...before, ...details })
  })
})

describe('markRead', () => {
  const day = (year: number) => new Date(year, 5, 1, 12).getTime()
  function setup() {
    const port = fakePort()
    const store = createLibraryStore(port, () => day(2026))
    for (const id of ['want', 'reading', 'dated', 'undated']) store.add({ ...info, id }, id === 'reading' ? 'reading' : id === 'want' ? 'want' : 'read')
    store.restore({ ...(store.get('undated') as Book), finishedAt: null })
    return { port, store, all: ['want', 'reading', 'dated', 'undated'] }
  }
  it('puts them in the year, without a day, and keeps the dates there were', () => {
    const { port, store, all } = setup()
    const batches = port.batches
    const snapshot = store.getSnapshot()
    const before = store.markRead(all, 2026)
    assert.deepEqual(before.map((b) => b.id), ['want', 'reading', 'undated'])
    for (const { id } of before) {
      const book = store.get(id)
      assert.deepEqual([book?.shelf, book?.finishedYearOnly, new Date(book?.finishedAt ?? 0).getFullYear()], ['read', true, 2026], id)
    }
    assert.equal(store.get('dated')?.finishedYearOnly, undefined)
    store.restoreMany(before)
    assert.deepEqual(store.getSnapshot(), snapshot)
    return store.flush().then(() => assert.equal(port.batches, batches + 2))
  })
  it('leaves them without a date when nobody remembers', () => {
    const { store, all } = setup()
    assert.deepEqual(store.markRead(all, null).map((b) => b.id), ['want', 'reading'])
    assert.deepEqual([store.get('want')?.shelf, store.get('want')?.finishedAt], ['read', null])
    assert.deepEqual(store.markRead(all, null), [])
  })
  it('gives no year to a book started later', () => {
    const { store } = setup()
    store.markRead(['reading'], 2020)
    assert.deepEqual([store.get('reading')?.shelf, store.get('reading')?.finishedAt], ['read', null])
  })
})

describe('upgradeCover', () => {
  it('changes the picture and it is not an edit', () => {
    const store = createLibraryStore(fakePort(), () => 100)
    store.add(info, 'want')
    const before = store.get('v1') as Book
    store.upgradeCover('v1', 'https://covers.openlibrary.org/b/isbn/1-L.jpg?default=false')
    assert.deepEqual(store.get('v1'), { ...before, coverUrl: 'https://covers.openlibrary.org/b/isbn/1-L.jpg?default=false' })
  })
})

describe('merging a loan or a format taken back', () => {
  it('takes them off with a complete copy, and keeps them with one that may not know of them', () => {
    for (const complete of [true, false]) {
      const store = createLibraryStore(fakePort(), () => 100)
      store.add(info, 'read')
      const bare = store.get('v1') as Book
      store.setFormat('v1', 'paper')
      store.setLoan('v1', 'Ana')
      store.merge([{ ...bare, updatedAt: 9999 }], { complete })
      assert.deepEqual([store.get('v1')?.format, store.get('v1')?.lentTo?.name], complete ? [undefined, undefined] : ['paper', 'Ana'])
    }
  })
})
