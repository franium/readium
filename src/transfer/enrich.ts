import { needsDetails, type Book, type BookInfo } from '../library/book.ts'

export { needsDetails, withMissingDetails } from '../library/book.ts'

/** Goodreads appends the series to titles: "Dune (Dune, #1)". */
function baseTitle(title: string): string {
  return title.replace(/\s*\([^)]*#\s*[\d.]+\)\s*$/, '').trim()
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export function lookupQuery(book: Pick<Book, 'title' | 'authors'>): string {
  const author = book.authors[0]
  // Plain words, not intitle:/inauthor:, so the Open Library fallback understands the query too.
  return author ? `${baseTitle(book.title)} ${author}` : baseTitle(book.title)
}

/** The result with the same title and an author in common; a near miss is worse than nothing. */
export function pickMatch(book: Pick<Book, 'title' | 'authors'>, results: readonly BookInfo[]): BookInfo | undefined {
  const title = normalize(baseTitle(book.title))
  const surname = normalize(book.authors[0] ?? '').split(' ').pop() ?? ''
  return results.find((result) => {
    const sameTitle = normalize(result.title) === title
    const sharedAuthor = !surname || result.authors.some((a) => normalize(a).split(' ').includes(surname))
    return sameTitle && sharedAuthor
  })
}

type EnrichOptions = {
  search: (query: string) => Promise<BookInfo[]>
  /** Saves the match; returns whether the book actually gained a field. */
  apply: (id: string, info: BookInfo) => boolean
  /** Pause between lookups so a large import stays within the search quota. */
  delayMs?: number
}

/** Looks up, one by one, the books that need details. Returns how many gained a field. */
export async function enrichBooks(books: readonly Book[], { search, apply, delayMs = 300 }: EnrichOptions): Promise<number> {
  let filled = 0
  for (const book of books) {
    if (!needsDetails(book)) continue
    try {
      const match = pickMatch(book, await search(lookupQuery(book)))
      if (match && apply(book.id, match)) filled += 1
    } catch {
      // One failed lookup (quota, offline) must not stop the rest.
    }
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
  return filled
}
