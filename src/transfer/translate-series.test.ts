import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createLibraryStore } from '../library/library-store.ts'
import { keepSeriesName, keptSeriesNames, translateSeries } from './translate-series.ts'

const port = { loadAll: async () => [], save: async () => {}, saveMany: async () => {}, remove: async () => {} }
const info = (id: string) => ({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null })
const NAMES = { original: 'The Saga', spanish: 'La saga' }

function setup(name = 'The Saga') {
  const library = createLibraryStore(port, () => 5)
  for (const [index, id] of ['a', 'b'].entries()) {
    library.add(info(id), 'want')
    library.setSeries(id, { name, position: index + 1, key: 'OL9L' })
  }
  const values = new Map<string, string>()
  const settings = { text: (key: string) => values.get(key) ?? null, setText: (key: string, value: string) => void values.set(key, value) }
  const asked: string[] = []
  const run = (names: typeof NAMES | { original: string; spanish: null } | Error = NAMES, now = 10) =>
    translateSeries(library, settings, {
      delayMs: 0,
      now: () => now,
      fetchNames: async (key) => {
        asked.push(key)
        if (names instanceof Error) throw names
        return names
      },
    })
  return { library, settings, asked, run, series: () => library.getSnapshot().map((b) => b.series?.name) }
}

describe('translateSeries', () => {
  it('renames every book of the series, asks once, and it is not an edit', async () => {
    const { library, asked, run, series } = setup()
    const before = library.get('a')?.updatedAt
    await run()
    await run()
    assert.deepEqual(series(), ['La saga', 'La saga'])
    assert.deepEqual([library.get('b')?.series?.position, library.get('b')?.series?.key], [2, 'OL9L'])
    assert.equal(library.get('a')?.updatedAt, before)
    assert.deepEqual(asked, ['OL9L'])
  })
  it('leaves alone the names the reader chose, the original one included', async () => {
    const own = setup('Mi saga')
    await own.run()
    assert.deepEqual(own.series(), ['Mi saga', 'Mi saga'])
    const back = setup()
    keepSeriesName(back.settings, 'OL9L')
    await back.run()
    assert.deepEqual([back.series(), back.asked], [['The Saga', 'The Saga'], []])
  })
  it('asks again after a failure at once, and after a while when there was no name', async () => {
    const { asked, run, series } = setup()
    await run(new Error('offline'))
    await run({ original: 'The Saga', spanish: null })
    await run()
    assert.equal(asked.length, 2)
    await run(NAMES, 100 * 24 * 60 * 60 * 1000)
    assert.deepEqual(series(), ['La saga', 'La saga'])
  })
})

describe('keptSeriesNames', () => {
  it('lists only the series named by hand', async () => {
    const { settings, run } = setup()
    await run()
    const kept = setup()
    keepSeriesName(kept.settings, 'OL9L')
    const keys = (s: typeof settings) => ({ ...s, keysWithPrefix: (prefix: string) => ['series:name:OL9L'].filter((k) => s.text(k) !== null).map((k) => k.slice(prefix.length)) })
    assert.deepEqual(keptSeriesNames(keys(settings)), [])
    assert.deepEqual(keptSeriesNames(keys(kept.settings)), ['OL9L'])
  })
})
