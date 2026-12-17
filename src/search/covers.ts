import { normalizeKey, type BookInfo } from '../library/book.ts'
import { bareTitle } from '../library/series.ts'
import { searchDocs, titlesOf, type Edition, type GetJson } from './catalog-facts.ts'

const OPEN_LIBRARY = 'https://openlibrary.org'
/** The same book is often filed more than once, each with covers of its own. */
const MAX_WORKS = 2
export const MAX_COVERS = 30

type Sources = { search: (query: string) => Promise<BookInfo[]>; getJson: GetJson }

/** Covers of every edition Open Library has of the book, the Spanish ones first. */
async function fromOpenLibrary(title: string, author: string | undefined, getJson: GetJson): Promise<string[]> {
  const wanted = normalizeKey(title)
  const docs = await searchDocs(getJson, author ? `${title} ${author}` : title, 5)
  const works = docs
    .filter((doc) => titlesOf(doc).some((t) => normalizeKey(t) === wanted))
    .flatMap((doc) => doc.key?.split('/').pop() ?? [])
    .slice(0, MAX_WORKS)
  const answers = await Promise.all(works.map((work) => getJson(`${OPEN_LIBRARY}/works/${work}/editions.json?limit=100`)))
  const editions = answers.flatMap((body) => (body as { entries?: Edition[] } | null)?.entries ?? [])
  const spanish = (edition: Edition) => edition.languages?.some(({ key }) => key === '/languages/spa') ?? false
  return [...editions.filter(spanish), ...editions.filter((edition) => !spanish(edition))]
    .flatMap(({ covers }) => covers ?? [])
    .filter((id) => id > 0)
    .map((id) => `https://covers.openlibrary.org/b/id/${id}-M.jpg`)
}

/** Covers of the search results that are this book. */
async function fromSearch(title: string, author: string | undefined, search: Sources['search']): Promise<string[]> {
  const wanted = normalizeKey(title)
  const results = await search(author ? `${title} ${author}` : title)
  return results
    .filter((result) => ` ${normalizeKey(bareTitle(result.title))} `.includes(` ${wanted} `))
    .flatMap(({ coverUrl }) => coverUrl ?? [])
}

/** The covers the catalogues have for a book, without repeats. Rejects only when none of them answers. */
export async function fetchCovers(book: Pick<BookInfo, 'title' | 'authors'>, { search, getJson }: Sources): Promise<string[]> {
  const title = bareTitle(book.title)
  const author = book.authors[0]
  const answers = await Promise.allSettled([fromSearch(title, author, search), fromOpenLibrary(title, author, getJson)])
  const covers = answers.flatMap((answer) => (answer.status === 'fulfilled' ? answer.value : []))
  // Half an answer with nothing in it does not prove that there is nothing.
  if (covers.length === 0 && answers.some((answer) => answer.status === 'rejected')) throw new Error('No catalogue answered')
  return [...new Set(covers)].slice(0, MAX_COVERS)
}
