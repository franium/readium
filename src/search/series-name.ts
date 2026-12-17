import { normalizeKey } from '../library/book.ts'
import { searchDocs, seriesIndex, type GetJson } from './catalog-facts.ts'

const WIKIDATA = 'https://query.wikidata.org/sparql'
/** Enough volumes to recognise a series by. */
const MAX_WORKS = 20

type Cell = { value?: string }
type Row = { work?: Cell; series?: Cell; es?: Cell; en?: Cell }

/** The name Open Library gives a series, and the one it has in Spanish; null when nobody knows it. */
export type SeriesNames = { original: string; spanish: string | null }

function query(works: readonly string[]): string {
  const sparql = `SELECT ?work ?series ?es ?en WHERE {
VALUES ?work { ${works.map((work) => `"${work}"`).join(' ')} }
?book wdt:P648 ?work; wdt:P179 ?series.
?series rdfs:label ?es. FILTER(LANG(?es) = "es")
OPTIONAL { ?series rdfs:label ?en. FILTER(LANG(?en) = "en") }
}`
  return `${WIKIDATA}?format=json&query=${encodeURIComponent(sparql)}`
}

/** "la trilogía de la Fundación (serie)" reads better as "La trilogía de la Fundación". */
function tidy(name: string): string {
  const bare = name.replace(/\s*\([^()]*\)\s*$/, '').trim()
  return bare.charAt(0).toLocaleUpperCase('es') + bare.slice(1)
}

const similar = (a: string, b: string) => a !== '' && b !== '' && (a.includes(b) || b.includes(a))

/**
 * Looks up the Spanish name of a series. Wikidata knows books by their Open Library id, and the
 * series of each. A book may belong to several, such as a saga and its universe: the one named
 * alike wins, else the only one, if two books share it. It would rather find nothing than another series.
 */
export async function fetchSeriesNames(seriesKey: string, getJson: GetJson): Promise<SeriesNames | null> {
  const docs = await searchDocs(getJson, `series_key:${seriesKey}`, 100)
  const original = docs.map((doc) => doc.series_name?.[seriesIndex(doc, seriesKey)]?.trim()).find(Boolean)
  // They go into the query as they are.
  const works = docs.flatMap((doc) => doc.key?.match(/OL\d+W$/)?.[0] ?? []).slice(0, MAX_WORKS)
  if (!original || works.length === 0) return null
  const body = (await getJson(query(works))) as { results?: { bindings?: Row[] } } | null
  const found = new Map<string, { es: string; en: string; works: Set<string> }>()
  for (const { work, series, es, en } of body?.results?.bindings ?? []) {
    if (!work?.value || !series?.value || !es?.value) continue
    const known = found.get(series.value)
    if (known) known.works.add(work.value)
    else found.set(series.value, { es: es.value, en: en?.value ?? '', works: new Set([work.value]) })
  }
  const candidates = [...found.values()].sort((a, b) => b.works.size - a.works.size)
  const wanted = normalizeKey(original)
  const only = candidates.length === 1 && (candidates[0]?.works.size ?? 0) > 1 ? candidates[0] : undefined
  const match = candidates.find(({ en, es }) => similar(normalizeKey(en), wanted) || similar(normalizeKey(es), wanted)) ?? only
  return { original, spanish: match ? tidy(match.es) || null : null }
}
