import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createCoverFinder, fetchCover } from './missing-cover.ts'

const book = { title: 'It (Eso)', authors: ['Stephen King'], isbn: null }
const work = { title: 'It', author_name: ['Stephen King'], cover_i: 1, editions: { docs: [{ title: 'It', cover_i: 2 }] } }
const cover = (id: number) => `https://covers.openlibrary.org/b/id/${id}-M.jpg`

function fake(...answers: unknown[][]) {
  const urls: URL[] = []
  const getJson = async (url: string) => {
    urls.push(new URL(url))
    return { docs: answers[urls.length - 1] ?? [] }
  }
  return { urls, getJson }
}

describe('fetchCover', () => {
  it('takes the cover of the Spanish edition, whatever the title carries in brackets', async () => {
    const { urls, getJson } = fake([work])
    assert.equal(await fetchCover(book, getJson), cover(2))
    assert.equal(urls[0]?.searchParams.get('lang'), 'es')
    assert.equal(urls[0]?.searchParams.get('q'), 'It (Eso) Stephen King')
    // Open Library leaves the editions out unless the key of the work is asked for too.
    assert.match(urls[0]?.searchParams.get('fields') ?? '', /^key,/)
  })
  it('matches a translated title through its edition', async () => {
    const needful = { ...work, title: 'Needful Things', editions: { docs: [{ title: 'LA Tienda', cover_i: 5 }] } }
    assert.equal(await fetchCover({ ...book, title: 'La tienda' }, fake([needful]).getJson), cover(5))
  })
  it('asks by ISBN first, and by title when that edition has no cover', async () => {
    const { urls, getJson } = fake([{ ...work, editions: { docs: [{ title: 'Eso' }] } }], [work])
    assert.equal(await fetchCover({ ...book, isbn: '9786073156615' }, getJson), cover(2))
    assert.equal(urls[0]?.searchParams.get('q'), 'isbn:9786073156615')
  })
  it('settles for the cover of the work when no edition has one', async () => {
    assert.equal(await fetchCover(book, fake([{ ...work, editions: undefined }]).getJson), cover(1))
  })
  it('would rather show none than the cover of another book', async () => {
    const others = [{ ...work, title: 'Carrie', editions: { docs: [{ title: 'Carrie', cover_i: 9 }] } }, { ...work, author_name: ['Someone Else'] }]
    assert.equal(await fetchCover(book, fake(others).getJson), null)
  })
  it('does not guess by title alone when the author is unknown', async () => {
    const { urls, getJson } = fake([work])
    assert.equal(await fetchCover({ ...book, authors: [] }, getJson), null)
    assert.equal(urls.length, 0)
  })
})

describe('createCoverFinder', () => {
  it('looks each book up once and then knows the answer at once', async () => {
    const { urls, getJson } = fake([work])
    const finder = createCoverFinder(getJson)
    assert.equal(finder.known({ id: 'a' }), undefined)
    await Promise.all([finder.find({ ...book, id: 'a' }), finder.find({ ...book, id: 'a' })])
    assert.equal(finder.known({ id: 'a' }), cover(2))
    assert.equal(urls.length, 1)
  })
  it('tries again after a failure', async () => {
    let calls = 0
    const finder = createCoverFinder(async () => {
      calls += 1
      if (calls === 1) throw new Error('offline')
      return { docs: [work] }
    })
    assert.equal(await finder.find({ ...book, id: 'a' }), null)
    assert.equal(await finder.find({ ...book, id: 'a' }), cover(2))
  })
})
