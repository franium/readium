import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook, type Book } from './book.ts'
import { currentNews, lastVolume, newVolumes, parseNews, watchedSagas, NEWS_KEPT_MS } from './saga-news.ts'

const book = (id: string, shelf: Book['shelf'], series: Book['series']): Book => ({
  ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, shelf, 1),
  series,
})

describe('saga news', () => {
  const catalogue = new Map([
    [1, 'Uno'],
    [2, 'Dos'],
    [3, 'Tres'],
    [4, 'Cuatro'],
  ])
  it('learns where a saga stands on the first look, without news', () => {
    assert.deepEqual(newVolumes(null, catalogue, [1]), [])
    assert.equal(lastVolume(catalogue, [1]), 4)
  })
  it('finds the volumes past the last one known, leaving out those already here', () => {
    assert.deepEqual(newVolumes({ last: 2, at: 0 }, catalogue, [1, 2, 4]), [{ position: 3, title: 'Tres' }])
    assert.deepEqual(newVolumes({ last: 4, at: 0 }, catalogue, [1]), [])
  })
  it('watches sagas being followed or up to date, with a key, not the ones only waiting', () => {
    const books = [
      book('a', 'read', { name: 'Dune', position: 1, key: 'K1' }),
      book('b', 'want', { name: 'Mistborn', position: 1, key: 'K2' }),
      book('c', 'reading', { name: 'Sin clave', position: 1 }),
    ]
    assert.deepEqual(watchedSagas(books).map((g) => g.key), ['K1'])
  })
  it('drops old notices and those of a volume now in the library', () => {
    const news = [
      { seriesKey: 'K1', group: 'dune', name: 'Dune', position: 2, title: 'Dos', at: 100 },
      { seriesKey: 'K1', group: 'dune', name: 'Dune', position: 3, title: 'Tres', at: 100 },
      { seriesKey: 'K1', group: 'dune', name: 'Dune', position: 4, title: 'Cuatro', at: 0 },
    ]
    const books = [book('a', 'want', { name: 'Dune', position: 2, key: 'K1' })]
    assert.deepEqual(currentNews(news, books, NEWS_KEPT_MS + 50).map((n) => n.position), [3])
  })
  it('follows the series when it is renamed, and forgets it when it is gone', () => {
    const news = [{ seriesKey: 'K1', group: 'mistborn', name: 'Mistborn', position: 3, title: 'Tres', at: 100 }]
    const books = [book('a', 'read', { name: 'Nacidos de la bruma', position: 1, key: 'K1' })]
    assert.deepEqual(currentNews(news, books, 200).map((n) => [n.group, n.name]), [['nacidos de la bruma', 'Nacidos de la bruma']])
    assert.deepEqual(currentNews(news, [book('a', 'read', null)], 200), [])
  })
  it('reads stored notices safely', () => {
    assert.deepEqual([parseNews(null), parseNews('{'), parseNews('{}')], [[], [], []])
  })
})
