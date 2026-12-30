import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { bookIdFromSearch, createHardcoverSeriesClient, missingFrom, pickSeries, toVolume, volumeIdFromSearch, type OwnedVolume } from './hardcover-series.ts'

const volume = (position: number, title: string, spanish?: { title: string; isbn_13?: string }) => ({
  position,
  book: {
    id: position * 10,
    title,
    release_year: 2010 + position,
    pages: 1000,
    image: { url: `https://img/${position}.jpg` },
    contributions: [{ author: { name: 'Brandon Sanderson' } }],
    editions: [
      { title, language: { language: 'English' } },
      ...(spanish ? [{ ...spanish, pages: 1200, release_year: 2015, image: { url: `https://img/es${position}.jpg` }, language: { language: 'Spanish; Castilian' } }] : []),
    ],
  },
})

const owned = (position: number | null, isbn: string | null = null, title = 'El camino de los reyes'): OwnedVolume => ({
  position,
  isbn,
  title,
  authors: ['Brandon Sanderson'],
})

describe('pickSeries', () => {
  it('prefers the series where the book has the reader’s place, then the featured one', () => {
    const entries = [
      { position: 7, featured: false, series: { id: 1 } },
      { position: 1, featured: false, series: { id: 2 } },
      { position: 3, featured: true, series: { id: 3 } },
    ]
    assert.equal(pickSeries(entries, 1), 2)
    assert.equal(pickSeries(entries, null), 3)
    assert.equal(pickSeries([{ position: 1, series: { id: 4, canonical_id: 9 } }], 1), 9)
    assert.equal(pickSeries([], 1), null)
  })
})

describe('volumes', () => {
  it('takes the Spanish edition when there is one', () => {
    const v = toVolume(volume(2, 'Words of Radiance', { title: 'Palabras radiantes', isbn_13: '9788466657549' }))
    assert.deepEqual(v, {
      position: 2,
      book: {
        id: 'hardcover:20',
        title: 'Palabras radiantes',
        authors: ['Brandon Sanderson'],
        coverUrl: 'https://img/es2.jpg',
        publishedYear: 2015,
        pageCount: 1200,
        description: null,
        isbn: '9788466657549',
      },
    })
    assert.equal(toVolume(volume(3, 'Oathbringer'))?.book.title, 'Oathbringer')
  })
  it('leaves out what the reader has and the stories in between', () => {
    const entries = [volume(1, 'A'), { ...volume(2, 'B'), position: 2.5 }, volume(2, 'C'), volume(3, 'D'), volume(4, 'E')]
    const found = missingFrom(entries, [1], 2, 2030)
    assert.equal(found.total, 3)
    assert.deepEqual(found.volumes.map((v) => v.position), [2, 3])
    assert.equal(found.upcoming, undefined)
  })
  it('counts apart the volumes not out yet', () => {
    const unknown = { ...volume(5, 'F'), book: { ...volume(5, 'F').book, release_year: null } }
    const found = missingFrom([volume(1, 'A'), volume(2, 'B'), volume(3, 'C'), volume(4, 'D'), unknown], [1], 5, 2013)
    assert.deepEqual(found.volumes.map((v) => v.position), [2, 3])
    assert.equal(found.total, 2)
    assert.equal(found.upcoming, 2)
  })
})

describe('bookIdFromSearch', () => {
  it('finds the book by one of its titles and its author', () => {
    const hits = [
      { document: { id: '5', title: 'Mistborn', author_names: ['Brandon Sanderson'] } },
      { document: { id: '7', title: 'The Way of Kings', alternative_titles: ['El camino de los reyes'], author_names: ['Brandon Sanderson'] } },
    ]
    assert.equal(bookIdFromSearch(hits, owned(1)), 7)
    assert.equal(bookIdFromSearch(hits, { title: 'El camino de los reyes', authors: ['Otro'] }), null)
  })
})

describe('volumeIdFromSearch', () => {
  const by = ['Brandon Sanderson']
  const hits = [
    { document: { id: 3, title: 'Mistborn: The Hero of Ages', alternative_titles: ['Nacidos de la bruma: El héroe de las eras'], author_names: by } },
    { document: { id: 1, title: 'Mistborn: The Final Empire', alternative_titles: ['El imperio final (Nacidos de la bruma [Mistborn] 1)'], author_names: by } },
  ]
  it('finds the volume, not another one of the series', () => {
    assert.equal(volumeIdFromSearch(hits, 'El imperio final', by), 1)
    assert.equal(volumeIdFromSearch(hits, 'The Final Empire', by), 1)
    assert.equal(volumeIdFromSearch(hits, 'Nacidos de la bruma', by), null)
    assert.equal(volumeIdFromSearch(hits, 'El imperio final', ['Otro']), null)
  })
})

describe('createHardcoverSeriesClient', () => {
  function fake(answers: unknown[]) {
    const queries: string[] = []
    const fetchFn = async (_url: string, init?: { body?: string }) => {
      queries.push((JSON.parse(init?.body ?? '{}') as { query: string }).query.split('(')[0] ?? '')
      const data = answers.shift()
      return { ok: true, json: async () => (data instanceof Error ? { errors: [data.message] } : { data }) }
    }
    return { fetchFn, queries }
  }
  const token = { accessToken: async () => 'token' }
  const series = { series: [{ book_series: [volume(1, 'The Way of Kings'), volume(2, 'Words of Radiance', { title: 'Palabras radiantes' })] }] }

  it('finds the series by ISBN and lists what is missing, in two requests', async () => {
    const { fetchFn, queries } = fake([{ editions: [{ isbn_13: '978', book: { book_series: [{ position: 1, featured: true, series: { id: 42 } }] } }] }, series])
    const found = await createHardcoverSeriesClient(fetchFn, token).missing([owned(1, '978')], 5)
    assert.deepEqual(found?.volumes.map((v) => v.book.title), ['Palabras radiantes'])
    assert.deepEqual(queries, ['query SeriesByIsbn', 'query SeriesVolumes'])
  })
  it('counts from 1 a series with a book before its first volume, that one included', async () => {
    const at = (position: number, year: number, title: string) => ({ ...volume(position, title), book: { ...volume(position, title).book, release_year: year } })
    const saga = { series: [{ book_series: [at(0.5, 1993, 'The Last Wish'), at(0.75, 1992, 'Sword of Destiny'), at(1, 1994, 'Blood of Elves')] }] }
    const { fetchFn } = fake([{ editions: [{ isbn_13: '978', book: { book_series: [{ position: 1, series: { id: 42 } }] } }] }, saga])
    const found = await createHardcoverSeriesClient(fetchFn, token).missing([owned(1, '978', 'Blood of Elves')], 5)
    assert.deepEqual(found?.volumes.map((v) => [v.position, v.book.title]), [[1, 'The Last Wish'], [2, 'Sword of Destiny']])
    assert.deepEqual(found?.places, [3])
  })
  it('searches by title when no ISBN is known', async () => {
    const hits = { search: { results: { hits: [{ document: { id: 7, title: 'El camino de los reyes', author_names: ['Brandon Sanderson'] } }] } } }
    const { fetchFn, queries } = fake([hits, { books: [{ book_series: [{ position: 1, series: { id: 42 } }] }] }, series])
    const found = await createHardcoverSeriesClient(fetchFn, token).missing([owned(1)], 5)
    assert.equal(found?.total, 1)
    assert.deepEqual(queries, ['query SeriesBySearch', 'query SeriesOfBook', 'query SeriesVolumes'])
  })
  it('gives the original title and the series of a translation', async () => {
    const mistborn = { title: 'The Final Empire', book_series: [{ position: 1, series: { id: 1, name: 'Mistborn' } }] }
    const expected = { title: 'The Final Empire', series: { name: 'Mistborn', position: 1 } }
    const book = owned(null, '978', 'El imperio final')
    const byIsbn = fake([{ editions: [{ book: mistborn }] }])
    assert.deepEqual(await createHardcoverSeriesClient(byIsbn.fetchFn, token).work(book), expected)
    assert.equal(byIsbn.queries.length, 1)
    const hits = { search: { results: { hits: [{ document: { id: 7, title: 'The Final Empire', alternative_titles: ['El imperio final'], author_names: ['Brandon Sanderson'] } }] } } }
    const orphan = { editions: [{ book: { title: 'El imperio final', book_series: [] } }] }
    assert.deepEqual(await createHardcoverSeriesClient(fake([orphan, hits, { books: [mistborn] }]).fetchFn, token).work(book), expected)
    assert.equal(await createHardcoverSeriesClient(fake([]).fetchFn, { accessToken: async () => null }).work(book), null)
  })
  it('answers null when not connected or the series is unknown, and rejects when Hardcover fails', async () => {
    assert.equal(await createHardcoverSeriesClient(fake([]).fetchFn, { accessToken: async () => null }).missing([owned(1, '978')], 5), null)
    assert.equal(await createHardcoverSeriesClient(fake([{ editions: [] }, { search: { results: { hits: [] } } }]).fetchFn, token).missing([owned(1, '978')], 5), null)
    await assert.rejects(createHardcoverSeriesClient(fake([new Error('limit')]).fetchFn, token).missing([owned(1, '978')], 5))
  })
})
