import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fetchSeriesNames } from './series-name.ts'

const work = (n: number) => ({ key: `/works/OL${n}W`, title: `T${n}`, series_key: ['OL1L', 'OL9L'], series_name: ['Universe', 'The Saga'], series_position: ['1', String(n)] })
const row = (n: number, series: string, es: string, en = '') => ({ work: { value: `OL${n}W` }, series: { value: series }, es: { value: es }, ...(en && { en: { value: en } }) })

async function names(rows: unknown[], docs: unknown[] = [work(1), work(2)]) {
  const urls: URL[] = []
  const result = await fetchSeriesNames('OL9L', async (url) => {
    urls.push(new URL(url))
    return urls.length === 1 ? { docs } : { results: { bindings: rows } }
  })
  return { result, urls }
}

describe('fetchSeriesNames', () => {
  it('takes the series named alike, among those of its books', async () => {
    const { result, urls } = await names([row(1, 'u', 'Universo', 'Universe'), row(2, 'u', 'Universo', 'Universe'), row(1, 's', 'la saga (serie)', 'The Saga trilogy')])
    assert.deepEqual(result, { original: 'The Saga', spanish: 'La saga' })
    assert.equal(urls[1]?.host, 'query.wikidata.org')
    assert.match(urls[1]?.searchParams.get('query') ?? '', /"OL1W" "OL2W"/)
  })
  it('takes one named otherwise only when it is the only one and two books share it', async () => {
    assert.equal((await names([row(1, 's', 'Otra'), row(2, 's', 'Otra')])).result?.spanish, 'Otra')
    assert.equal((await names([row(1, 's', 'Otra')])).result?.spanish, null)
    assert.equal((await names([row(1, 's', 'Otra'), row(2, 's', 'Otra'), row(1, 't', 'Más')])).result?.spanish, null)
  })
  it('says when nobody knows', async () => {
    assert.deepEqual((await names([])).result, { original: 'The Saga', spanish: null })
    const unknown = await names([], [])
    assert.deepEqual([unknown.result, unknown.urls.length], [null, 1])
  })
})
