import { findDuplicate, type Book, type Shelf } from '../library/book.ts'
import { toIsbn13 } from '../search/isbn.ts'
import { creditedAuthors, graphql, hardcoverUserId, type FetchLike, type HardcoverContributor } from './hardcover-progress.ts'

type Image = { url?: string | null } | null | undefined
type Edition = { title?: string | null; isbn_13?: string | null; isbn_10?: string | null; pages?: number | null; image?: Image } | null | undefined

/** A book in the user's Hardcover library, as the import query returns it. */
export type HardcoverUserBook = {
  status_id: number
  rating?: number | null
  date_added?: string | null
  last_read_date?: string | null
  book?: {
    id: number
    title?: string | null
    description?: string | null
    release_year?: number | null
    pages?: number | null
    image?: Image
    cached_contributors?: HardcoverContributor[] | null
  } | null
  edition?: Edition
  user_book_reads?: { started_at?: string | null; finished_at?: string | null; progress_pages?: number | null; edition?: Edition }[]
}

// Readest only ever sets these two: 2 Currently Reading, 3 Read.
const SHELVES: Record<number, Shelf> = { 2: 'reading', 3: 'read' }

// One top-level field: a single token of the user's burst limit for the whole library.
const LIBRARY_QUERY = `query ReadiumLibrary($user_id: Int!) {
  user_books(where: { user_id: { _eq: $user_id }, status_id: { _in: [2, 3] } }, order_by: { updated_at: desc }, limit: 1000) {
    status_id
    rating
    date_added
    last_read_date
    book { id title description release_year pages image { url } cached_contributors }
    edition { title isbn_13 isbn_10 pages image { url } }
    user_book_reads(order_by: { started_at: desc_nulls_last }, limit: 1) {
      started_at
      finished_at
      progress_pages
      edition { title isbn_13 isbn_10 pages image { url } }
    }
  }
}`

/** Hardcover sends days ("2018-11-29"); noon keeps them on the same day in any time zone. */
function day(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null
  const time = new Date(`${value.slice(0, 10)}T12:00:00`).getTime()
  return Number.isNaN(time) ? null : time
}

const positive = (value: number | null | undefined) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null)

/** Readium books for the user's Hardcover books being read or already read. */
export function fromHardcoverLibrary(userBooks: readonly HardcoverUserBook[]): Book[] {
  return userBooks.flatMap((userBook): Book[] => {
    const shelf = SHELVES[userBook.status_id]
    const book = userBook.book
    if (!shelf || !book) return []
    const read = userBook.user_book_reads?.[0]
    // The edition actually read describes the copy best; the library edition and the book are fallbacks.
    const editions = [read?.edition, userBook.edition]
    // The edition's title is the one on the user's copy ("Tiempo de odio"), the book's is often the original.
    const title = [...editions.map((e) => e?.title), book.title].map((t) => t?.trim()).find(Boolean)
    if (!title) return []
    const pageCount = positive(editions.map((e) => e?.pages).find((p) => positive(p))) ?? positive(book.pages)
    const isbn = editions.map((e) => toIsbn13(e?.isbn_13) ?? toIsbn13(e?.isbn_10)).find(Boolean) ?? null
    const addedAt = day(userBook.date_added) ?? 0
    const startedAt = day(read?.started_at) ?? (shelf === 'reading' ? addedAt : null)
    const finishedAt = shelf === 'read' ? (day(read?.finished_at) ?? day(userBook.last_read_date)) : null
    const progress = shelf === 'reading' ? positive(read?.progress_pages) : null
    // Hardcover allows half stars (a numeric that may arrive as text); Readium keeps whole ones.
    const stars = positive(Number(userBook.rating))
    const rating = stars === null ? null : Math.min(5, Math.max(1, Math.round(stars)))
    return [
      {
        id: `hc:${book.id}`,
        title,
        authors: creditedAuthors(book.cached_contributors),
        coverUrl: editions.map((e) => e?.image?.url).find(Boolean) ?? book.image?.url ?? null,
        publishedYear: book.release_year ?? null,
        pageCount,
        description: book.description ?? null,
        isbn,
        shelf,
        rating,
        addedAt,
        startedAt,
        finishedAt,
        currentPage: progress === null ? null : Math.min(Math.round(progress), pageCount ?? progress),
        notes: null,
        pastReads: [],
        // Hardcover's own dates, so anything edited later in Readium is newer.
        updatedAt: Math.max(addedAt, startedAt ?? 0, finishedAt ?? 0),
      },
    ]
  })
}

/**
 * Imported books Readium does not have yet, under its id or as the same book (ISBN, or title and author).
 * Also keeps one of each when Hardcover holds the same book twice.
 */
export function onlyNewBooks(imported: readonly Book[], library: readonly Book[]): Book[] {
  const known = [...library]
  const fresh: Book[] = []
  for (const book of imported) {
    if (known.some((saved) => saved.id === book.id) || findDuplicate(known, book)) continue
    known.push(book)
    fresh.push(book)
  }
  return fresh
}

/** The signed-in user's Hardcover books being read or already read. Read-only. */
export async function fetchHardcoverLibrary(fetchFn: FetchLike, token: string): Promise<HardcoverUserBook[]> {
  const userId = await hardcoverUserId(fetchFn, token)
  const { user_books: userBooks = [] } = await graphql<{ user_books?: HardcoverUserBook[] }>(fetchFn, token, LIBRARY_QUERY, {
    user_id: userId,
  })
  return userBooks
}

/**
 * The year the user read the book: when they finished it, or this year while they are reading it.
 * Null when Hardcover has no finish date (most imported histories): never guessed from other dates.
 */
export function readYear(book: Book, now: number): number | null {
  if (book.shelf === 'reading') return new Date(now).getFullYear()
  return book.finishedAt === null ? null : new Date(book.finishedAt).getFullYear()
}

/** The years the books were read in, newest first. */
export function readYearsOf(books: readonly Book[], now: number): number[] {
  const years = new Set(books.map((book) => readYear(book, now)).filter((year): year is number => year !== null))
  return [...years].sort((a, b) => b - a)
}
