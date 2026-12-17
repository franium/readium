import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fetchCatalogFacts, fetchNextVolume } from './catalog-facts.ts'

const doc = {
  key: '/works/OL1W',
  title: 'The Name of the Wind',
  author_name: ['Patrick Rothfuss'],
  subject: ['Fantasy fiction', 'Fiction, fantasy, epic'],
  series_key: ['OL9L'],
  series_name: ['The Kingkiller Chronicle'],
  series_position: ['1'],
  editions: { docs: [{ title: 'El nombre del viento' }] },
}
const book = { title: 'El nombre del viento (Crónica, #1)', authors: ['Patrick Rothfuss'], isbn: null }
const FACTS = { series: { name: 'The Kingkiller Chronicle', position: 1, key: 'OL9L' }, topics: ['fantasy'] }

function fake(answers: ((url: URL) => unknown)[]) {
  const urls: URL[] = []
  const getJson = async (url: string) => {
    urls.push(new URL(url))
    return answers[urls.length - 1]?.(new URL(url))
  }
  return { urls, getJson }
}

describe('fetchCatalogFacts', () => {
  it('matches a translated title through its edition, without the series in the query', async () => {
    const { urls, getJson } = fake([() => ({ docs: [{ title: 'Other' }, doc] })])
    assert.deepEqual(await fetchCatalogFacts(book, getJson), FACTS)
    assert.equal(urls[0]?.searchParams.get('q'), 'El nombre del viento Patrick Rothfuss')
  })
  it('asks by ISBN first and by title when that finds nothing', async () => {
    const { urls, getJson } = fake([() => ({ docs: [] }), () => ({ docs: [doc] })])
    assert.deepEqual(await fetchCatalogFacts({ ...book, isbn: '9788401352836' }, getJson), FACTS)
    assert.equal(urls[0]?.searchParams.get('q'), 'isbn:9788401352836')
    assert.equal(urls.length, 2)
  })
  it('looks past empty duplicates, found by ISBN or by title', async () => {
    const stub = { key: '/works/OL5W', title: 'El nombre del viento' }
    const { urls, getJson } = fake([() => ({ docs: [stub] }), () => ({ docs: [stub, doc] })])
    assert.deepEqual(await fetchCatalogFacts({ ...book, isbn: '9788401352836' }, getJson), FACTS)
    assert.equal(urls.length, 2)
  })
  it('keeps what the ISBN did say', async () => {
    const byIsbn = { title: 'X', subject: ['Horror', 'Horror fiction'] }
    const { getJson } = fake([() => ({ docs: [byIsbn] }), () => ({ docs: [doc] })])
    assert.deepEqual(await fetchCatalogFacts({ ...book, isbn: '9788401352836' }, getJson), { ...FACTS, topics: ['horror'] })
  })
  it('matches editions titled in two languages', async () => {
    const both = { ...doc, editions: { docs: [{ title: 'El Nombre del Viento / The Name of the Wind' }] } }
    assert.deepEqual(await fetchCatalogFacts(book, fake([() => ({ docs: [both] })]).getJson), FACTS)
  })
  it('would rather know nothing than take another book', async () => {
    const { getJson } = fake([() => ({ docs: [{ ...doc, title: 'Nope', editions: { docs: [{ title: 'No' }] } }] })])
    assert.deepEqual(await fetchCatalogFacts(book, getJson), { series: null, topics: [] })
  })
  it('falls back to the series named among the subjects', async () => {
    const { getJson } = fake([() => ({ docs: [{ ...doc, series_key: undefined, series_name: undefined, series_position: undefined, subject: ['series:Harry_Potter'] }] })])
    assert.deepEqual((await fetchCatalogFacts(book, getJson)).series, { name: 'Harry Potter', position: null })
  })
  it('lets a network failure through, so the book is asked about again', async () => {
    await assert.rejects(fetchCatalogFacts(book, async () => Promise.reject(new Error('offline'))), /offline/)
  })
})

describe('fetchNextVolume', () => {
  const volumes = {
    docs: [
      { key: '/works/OL1W', title: 'One', series_position: ['1'], author_name: ['P'] },
      { key: '/works/OL3W', title: 'Three', series_position: ['3'], author_name: ['P'] },
      { key: '/works/OL2W', title: 'Two', series_position: ['2'], author_name: ['P'] },
    ],
  }
  it('returns the next volume in its Spanish edition', async () => {
    const { urls, getJson } = fake([
      () => volumes,
      () => ({
        entries: [
          { title: 'Two', languages: [{ key: '/languages/eng' }], covers: [1] },
          { title: 'Dos', languages: [{ key: '/languages/spa' }] },
          { title: 'Dos con portada', languages: [{ key: '/languages/spa' }], covers: [-1, 7], isbn_13: ['978-84-01-33963-9'] },
        ],
      }),
    ])
    const next = await fetchNextVolume('OL9L', 1, getJson)
    assert.equal(next?.id, 'ol:OL2W')
    assert.equal(next?.title, 'Dos con portada')
    assert.equal(next?.coverUrl, 'https://covers.openlibrary.org/b/id/7-M.jpg')
    assert.equal(next?.isbn, '9788401339639')
    assert.equal(urls[0]?.searchParams.get('q'), 'series_key:OL9L')
    assert.equal(urls[1]?.pathname, '/works/OL2W/editions.json')
  })
  it('returns null after the last volume', async () => {
    assert.equal(await fetchNextVolume('OL9L', 3, fake([() => volumes]).getJson), null)
  })
})
