import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { findSharperCover, isbnCoverUrl } from './sharper-cover.ts'

const ISBN = '9788433902559'
const small = 'https://books.google.com/books/content?id=a&img=1&zoom=1'
const sizes = (widths: Record<string, number | Error>) => {
  const asked: string[] = []
  const load = async (url: string) => {
    asked.push(url)
    const width = widths[url] ?? new Error('404')
    if (width instanceof Error) throw width
    return { width }
  }
  return { asked, load }
}

describe('findSharperCover', () => {
  it('takes the large one of the edition when the cover is small', async () => {
    const { load } = sizes({ [`${small}&fife=w600`]: 128, [isbnCoverUrl(ISBN)]: 500 })
    assert.equal(await findSharperCover({ coverUrl: small, isbn: ISBN }, load), isbnCoverUrl(ISBN))
  })
  it('keeps the cover when it is sharp, or the other is no better or missing', async () => {
    const sharp = sizes({ [`${small}&fife=w600`]: 600 })
    assert.equal(await findSharperCover({ coverUrl: small, isbn: ISBN }, sharp.load), null)
    assert.equal(sharp.asked.length, 1)
    assert.equal(await findSharperCover({ coverUrl: small, isbn: ISBN }, sizes({ [`${small}&fife=w600`]: 128, [isbnCoverUrl(ISBN)]: 100 }).load), null)
    assert.equal(await findSharperCover({ coverUrl: small, isbn: ISBN }, sizes({ [`${small}&fife=w600`]: 128 }).load), null)
  })
  it('fills a missing cover', async () => {
    assert.equal(await findSharperCover({ coverUrl: null, isbn: ISBN }, sizes({ [isbnCoverUrl(ISBN)]: 300 }).load), isbnCoverUrl(ISBN))
  })
  it('leaves alone a photo of the reader, a book without ISBN, and the same cover', async () => {
    const { asked, load } = sizes({})
    assert.equal(await findSharperCover({ coverUrl: 'data:image/jpeg;base64,AA', isbn: ISBN }, load), null)
    assert.equal(await findSharperCover({ coverUrl: small, isbn: null }, load), null)
    assert.equal(await findSharperCover({ coverUrl: isbnCoverUrl(ISBN), isbn: ISBN }, load), null)
    assert.deepEqual(asked, [])
  })
  it('cannot tell when the cover it has does not load either', async () => {
    await assert.rejects(findSharperCover({ coverUrl: small, isbn: ISBN }, sizes({}).load))
  })
})
