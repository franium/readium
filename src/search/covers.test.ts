import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { BookInfo } from '../library/book.ts'
import { fetchCovers } from './covers.ts'

const result = (title: string, coverUrl: string | null): BookInfo => ({ id: title, title, authors: [], coverUrl, publishedYear: null, pageCount: null, description: null })
const book = { title: 'Dune (Dune, #1)', authors: ['Frank Herbert'] }
const ol = (id: number) => `https://covers.openlibrary.org/b/id/${id}-M.jpg`
const openLibrary = async (url: string) =>
  url.includes('/search.json')
    ? { docs: [{ key: '/works/OL1W', title: 'Dune' }, { key: '/works/OL2W', title: 'Dune Messiah' }] }
    : url.includes('OL1W')
      ? { entries: [{ covers: [1, -1] }, { covers: [2, 1], languages: [{ key: '/languages/spa' }] }] }
      : assert.fail('asked about another book')
const offline = async () => Promise.reject(new Error('offline'))

describe('fetchCovers', () => {
  it('joins the catalogues, only for this book, Spanish editions first and without repeats', async () => {
    const queries: string[] = []
    const search = async (query: string) => {
      queries.push(query)
      return [result('Dune', 'g1'), result('Dune', null), result('Dune. Edición ilustrada', 'g2'), result('Emma', 'x'), result('Dunedin', 'y')]
    }
    assert.deepEqual(await fetchCovers(book, { search, getJson: openLibrary }), ['g1', 'g2', ol(2), ol(1)])
    assert.deepEqual(queries, ['Dune Frank Herbert'])
  })
  it('makes do with the one that answers', async () => {
    assert.deepEqual(await fetchCovers(book, { search: offline, getJson: openLibrary }), [ol(2), ol(1)])
    assert.deepEqual(await fetchCovers(book, { search: async () => [result('Dune', 'g1')], getJson: offline }), ['g1'])
  })
  it('tells finding nothing from not being able to look', async () => {
    assert.deepEqual(await fetchCovers(book, { search: async () => [], getJson: async () => ({ docs: [] }) }), [])
    await assert.rejects(fetchCovers(book, { search: async () => [], getJson: offline }))
  })
})
