import { normalizeKey, type Book } from '../library/book.ts'
import { bareTitle, seriesFromTitle, titleParts, type CatalogFacts } from '../library/series.ts'
import { fetchCatalogFacts, type GetJson } from './catalog-facts.ts'
import type { HardcoverWork, OwnedVolume } from './hardcover-series.ts'

/**
 * The series and topics of a book. Open Library often lacks the Spanish edition, or has it apart from the
 * work that names the series: then Hardcover gives the original title, and Open Library is asked by it.
 * That way the series has Open Library's id, like the rest, and only if it fails is Hardcover's name used.
 */
export async function fetchBookFacts(
  book: Pick<Book, 'title' | 'authors' | 'isbn' | 'series'>,
  getJson: GetJson,
  findWork: (volume: OwnedVolume) => Promise<HardcoverWork | null>,
): Promise<CatalogFacts> {
  let facts = await fetchCatalogFacts(book, getJson)
  // "Nacidos de la bruma: El imperio final / Mistborn: The Final Empire": by each volume title in it.
  for (const title of titleParts(book.title).own) {
    if (facts.series || book.series === null) break
    const found = await fetchCatalogFacts({ title, authors: book.authors, isbn: null }, getJson)
    facts = { series: found.series, topics: facts.topics.length > 0 ? facts.topics : found.topics }
  }
  // Nothing to look for when it is known, or the reader said it has none.
  if (facts.series || book.series === null || book.series?.key) return facts
  const title = bareTitle(book.title)
  const position = (book.series ?? seriesFromTitle(book.title))?.position ?? null
  let work: HardcoverWork | null
  try {
    work = await findWork({ title, authors: book.authors, isbn: book.isbn, position })
  } catch {
    return { ...facts, partial: true }
  }
  if (!work) return facts
  const original =
    work.title && normalizeKey(work.title) !== normalizeKey(title)
      ? await fetchCatalogFacts({ title: work.title, authors: book.authors, isbn: null }, getJson)
      : null
  return {
    series: original?.series ?? work.series,
    topics: facts.topics.length > 0 ? facts.topics : (original?.topics ?? []),
  }
}
