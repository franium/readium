import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book } from '../library/book.ts'
import { createLibraryStore } from '../library/library-store.ts'
import { classifyLibrary, needsFacts } from './classify.ts'

const port = { loadAll: async () => [], save: async () => {}, saveMany: async () => {}, remove: async () => {} }
const info = (id: string) => ({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null })
const nothing = { series: null, topics: [] }

function setup(...ids: string[]) {
  const library = createLibraryStore(port, () => 5)
  for (const id of ids) library.add(info(id), 'want')
  return library
}

describe('classifyLibrary', () => {
  it('asks once about every book, also those added meanwhile and those nobody knows', async () => {
    const library = setup('a', 'b')
    const asked: string[] = []
    const fetchFacts = async ({ id }: { id: string }) => {
      asked.push(id)
      if (id === 'b') library.add(info('c'), 'want')
      return nothing
    }
    await classifyLibrary(library, { fetchFacts, delayMs: 0 })
    await classifyLibrary(library, { fetchFacts, delayMs: 0 })
    assert.deepEqual(asked, ['a', 'b', 'c'])
  })
  it('skips books the reader classified', async () => {
    const library = setup('a')
    library.setSeries('a', null)
    library.setTopics('a', [])
    await classifyLibrary(library, { fetchFacts: async () => assert.fail('asked'), delayMs: 0 })
  })
  it('asks again about what an older version of the lookup did not find', async () => {
    const library = setup('a')
    library.restore({ ...(library.get('a') as Book), catalogVersion: 0 })
    const asked: string[] = []
    await classifyLibrary(library, { fetchFacts: async ({ id }) => (asked.push(id), nothing), delayMs: 0 })
    assert.deepEqual(asked, ['a'])
  })
  it('stops at a failure and tries the same book next time', async () => {
    const library = setup('a', 'b')
    const asked: string[] = []
    await classifyLibrary(library, { fetchFacts: async ({ id }) => (asked.push(id), Promise.reject(new Error('429'))), delayMs: 0 })
    await classifyLibrary(library, { fetchFacts: async ({ id }) => (asked.push(id), nothing), delayMs: 0 })
    assert.deepEqual(asked, ['a', 'a', 'b'])
  })
  it('goes on after a partial answer, and asks again in the next run', async () => {
    const library = setup('a', 'b')
    const asked: string[] = []
    const run = (partial: boolean) =>
      classifyLibrary(library, { fetchFacts: async ({ id }) => (asked.push(id), { ...nothing, ...(partial && id === 'a' && { partial: true as const }) }), delayMs: 0 })
    await run(true)
    await run(false)
    assert.deepEqual(asked, ['a', 'b', 'a'])
  })
  it('stops when the app is no longer active', async () => {
    await classifyLibrary(setup('a'), { fetchFacts: async () => assert.fail('asked'), active: () => false })
  })
  it("asks about a series without Open Library's id, once", () => {
    const base = { ...setup('a').getSnapshot()[0]!, topics: [] }
    assert.equal(needsFacts({ ...base, series: { name: 'S', position: 1 } }), true)
    assert.equal(needsFacts({ ...base, series: { name: 'S', position: 1, key: 'K' } }), false)
    assert.equal(needsFacts({ ...base, series: null }), false)
    assert.equal(needsFacts({ ...base, series: { name: 'S', position: 1 }, catalogVersion: 99 }), false)
  })
})
