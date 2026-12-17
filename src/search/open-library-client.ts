import type { GetJson } from './catalog-facts'

const TIMEOUT_MS = 20_000
/** Wikidata asks every app to say who it is, and turns away those that do not. */
const WIKIDATA_HEADERS = { Accept: 'application/sparql-results+json', 'User-Agent': 'Readium (https://github.com/franium/readium)' }

export const getJson: GetJson = async (url) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  const wikidata = url.startsWith('https://query.wikidata.org/')
  try {
    const response = await fetch(url, { signal: controller.signal, ...(wikidata && { headers: WIKIDATA_HEADERS }) })
    if (!response.ok) throw new Error(`${wikidata ? 'Wikidata' : 'Open Library'} responded ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}
