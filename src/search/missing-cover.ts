import { normalizeKey, type BookInfo } from '../library/book.ts'
import { bareTitle } from '../library/series.ts'
import type { GetJson } from './catalog-facts.ts'

type Wanted = Pick<BookInfo, 'title' | 'authors' | 'isbn'>
type Doc = {
  title?: string
  author_name?: string[]
  cover_i?: number
  editions?: { docs?: { title?: string; cover_i?: number }[] }
}

/** Without `key`, Open Library sends every work with an empty list of editions. */
const FIELDS = 'key,title,author_name,cover_i,editions,editions.title,editions.cover_i'

async function searchDocs(getJson: GetJson, q: string, limit: number): Promise<Doc[]> {
  // `lang` makes Open Library answer with the Spanish edition of each work when there is one.
  const params = new URLSearchParams({ q, limit: String(limit), lang: 'es', fields: FIELDS })
  return ((await getJson(`https://openlibrary.org/search.json?${params.toString()}`)) as { docs?: Doc[] } | null)?.docs ?? []
}

const coverUrl = (id: number) => `https://covers.openlibrary.org/b/id/${id}-M.jpg`
const editionCover = (doc: Doc) => doc.editions?.docs?.find((e) => e.cover_i)?.cover_i
const surnameOf = (author: string) => normalizeKey(author).split(' ').pop() ?? ''

/** "It (Eso)" is also "It", and "Criaturas luminosas / Remarkably Bright Creatures" either of them. */
const titleKeys = (title: string): string[] =>
  [title, ...title.split(' / '), title.replace(/\s*\([^)]*\)\s*$/, '')].map(normalizeKey).filter(Boolean)

/** A cover from Open Library for a book Google Books has no image of; null rather than another book's. */
export async function fetchCover(book: Wanted, getJson: GetJson): Promise<string | null> {
  if (book.isbn) {
    const [doc] = await searchDocs(getJson, `isbn:${book.isbn}`, 1)
    const id = doc && editionCover(doc)
    if (id) return coverUrl(id)
  }
  const author = book.authors[0]
  if (!author) return null
  const title = bareTitle(book.title)
  const keys = new Set(titleKeys(title))
  const surname = surnameOf(author)
  const docs = (await searchDocs(getJson, `${title} ${author}`, 5)).filter(
    (doc) =>
      doc.author_name?.some((name) => surnameOf(name) === surname) &&
      [doc.title, ...(doc.editions?.docs ?? []).map((e) => e.title)].some((t) => t && titleKeys(t).some((key) => keys.has(key))),
  )
  const id = docs.map(editionCover).find(Boolean) ?? docs.find((doc) => doc.cover_i)?.cover_i
  return id ? coverUrl(id) : null
}

/** Looks each book up once; a failed lookup (offline, quota) is tried again the next time it is asked for. */
export function createCoverFinder(getJson: GetJson) {
  const found = new Map<string, string | null>()
  const pending = new Map<string, Promise<string | null>>()
  return {
    /** The answer if it is already known; undefined when the book has not been looked up. */
    known: (book: Pick<BookInfo, 'id'>): string | null | undefined => found.get(book.id),
    find(book: Wanted & Pick<BookInfo, 'id'>): Promise<string | null> {
      const known = found.get(book.id)
      if (known !== undefined) return Promise.resolve(known)
      const running = pending.get(book.id)
      if (running) return running
      const lookup = fetchCover(book, getJson)
        .then((url) => {
          found.set(book.id, url)
          return url
        })
        .catch(() => null)
        .finally(() => pending.delete(book.id))
      pending.set(book.id, lookup)
      return lookup
    },
  }
}
