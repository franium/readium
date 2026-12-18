import type { BookInfo } from '../library/book.ts'
import { normalizeQuery, spanishFirst } from './google-books.ts'

const ENDPOINT = 'https://openlibrary.org/search.json'
const FIELDS = 'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,language,ratings_average,ratings_count'

export type Doc = {
  key?: string
  title?: string
  author_name?: string[]
  first_publish_year?: number
  number_of_pages_median?: number
  cover_i?: number
  /** MARC codes of the languages it was published in, such as "spa". */
  language?: string[]
  ratings_average?: number
  ratings_count?: number
}

export function buildOpenLibraryUrl(query: string, limit: number): string {
  const params = new URLSearchParams({ q: normalizeQuery(query), limit: String(limit), fields: FIELDS })
  return `${ENDPOINT}?${params.toString()}`
}

export const idOf = (doc: Doc): string | null => {
  const workId = doc.key?.split('/').pop()
  return workId ? `ol:${workId}` : null
}

export function mapDoc(doc: Doc): BookInfo | null {
  const id = idOf(doc)
  if (!id || !doc.title) return null
  return {
    id,
    title: doc.title,
    authors: doc.author_name ?? [],
    publishedYear: doc.first_publish_year ?? null,
    pageCount: doc.number_of_pages_median ?? null,
    description: null,
    coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
    isbn: null,
  }
}

export function parseOpenLibraryResponse(body: { docs?: Doc[] } | null | undefined): BookInfo[] {
  const seen = new Set<string>()
  const books: { item: BookInfo; spanish: boolean }[] = []
  for (const doc of body?.docs ?? []) {
    const book = mapDoc(doc)
    if (book && !seen.has(book.id)) {
      seen.add(book.id)
      books.push({ item: book, spanish: doc.language?.includes('spa') ?? false })
    }
  }
  return spanishFirst(books)
}
