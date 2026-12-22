import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fetchBookFacts } from './book-facts.ts'

const book = { title: 'El imperio final', authors: ['Brandon Sanderson'], isbn: null }
const original = {
  key: '/works/OL1W',
  title: 'The Final Empire',
  subject: ['Fantasy fiction', 'Fiction, fantasy, epic'],
  series_key: ['OL9L'],
  series_name: ['Mistborn'],
  series_position: ['1'],
}
const work = { title: 'The Final Empire', series: { name: 'The Mistborn Saga', position: 1 } }
/** Open Library, which only knows the book by its original title. */
const openLibrary = async (url: string) => ({ docs: new URL(url).searchParams.get('q')?.startsWith('The Final Empire') ? [original] : [] })
const nobody = async () => ({ docs: [] })

describe('fetchBookFacts', () => {
  it('finds the series of a translation by its original title', async () => {
    assert.deepEqual(await fetchBookFacts(book, openLibrary, async () => work), {
      series: { name: 'Mistborn', position: 1, key: 'OL9L' },
      topics: ['fantasy'],
    })
  })
  it('looks up each title of an edition that joins the series, the volume and the original', async () => {
    const joined = { ...book, title: 'Nacidos de la Bruma: El imperio final / Mistborn:The Final Empire' }
    assert.equal((await fetchBookFacts(joined, openLibrary, async () => assert.fail('asked'))).series?.key, 'OL9L')
  })
  it("takes Hardcover's series when Open Library knows neither title", async () => {
    assert.deepEqual(await fetchBookFacts(book, nobody, async () => work), { series: work.series, topics: [] })
  })
  it('leaves Hardcover alone when Open Library knows it, or the reader said it has none', async () => {
    const never = async () => assert.fail('asked')
    assert.equal((await fetchBookFacts({ ...book, title: 'The Final Empire' }, openLibrary, never)).series?.key, 'OL9L')
    assert.equal((await fetchBookFacts({ ...book, series: null }, nobody, never)).series, null)
  })
  it('says the answer is partial when Hardcover fails, not when it does not know', async () => {
    assert.deepEqual(await fetchBookFacts(book, nobody, async () => Promise.reject(new Error('limit'))), { series: null, topics: [], partial: true })
    assert.deepEqual(await fetchBookFacts(book, nobody, async () => null), { series: null, topics: [] })
  })
})
