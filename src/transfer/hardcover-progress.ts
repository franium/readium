import type { Book } from '../library/book.ts'
import { isbn10From13, toIsbn13 } from '../search/isbn.ts'

/** A book the user is reading in Hardcover: the ISBN-13s of its editions, the page reached and that edition's length. */
export type HardcoverReading = { isbns: string[]; page: number; pages: number | null }

export type ProgressUpdate = { id: string; page: number }

/** Hardcover's page, on the Readium book's scale when both editions have a known length. */
function pageFor(book: Book, reading: HardcoverReading): number {
  const scaled =
    book.pageCount && reading.pages && reading.pages !== book.pageCount
      ? Math.round((reading.page * book.pageCount) / reading.pages)
      : reading.page
  // Pages are whole numbers in Readium; Hardcover could send a fraction.
  const page = Math.round(scaled)
  return book.pageCount ? Math.min(page, book.pageCount) : page
}

/**
 * Pages to move forward with what the user read elsewhere (Readest syncs to Hardcover).
 * Only books already on the reading shelf, matched by ISBN; progress never goes backwards.
 */
export function planProgressUpdates(books: readonly Book[], readings: readonly HardcoverReading[]): ProgressUpdate[] {
  const updates: ProgressUpdate[] = []
  for (const book of books) {
    if (book.shelf !== 'reading' || !book.isbn) continue
    const isbn = book.isbn
    const page = readings
      .filter((reading) => reading.page > 0 && reading.isbns.includes(isbn))
      .reduce((furthest, reading) => Math.max(furthest, pageFor(book, reading)), 0)
    if (page > (book.currentPage ?? 0)) updates.push({ id: book.id, page })
  }
  return updates
}

/** The Hardcover session lacks the library permission: the user must connect again to grant it. */
export class HardcoverScopeError extends Error {
  override name = 'HardcoverScopeError'
  constructor() {
    super('Hardcover session lacks the library permission')
  }
}

type FetchLike = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

const HARDCOVER = 'https://api.hardcover.app/v1/graphql'

// Only the user's id: `read:me:content` gives it without the email.
const ME_QUERY = 'query ReadiumMe { me { id } }'

// Status 2 is "Currently Reading". Each query has a single top-level field: one token of the burst limit.
const READING_QUERY = `query ReadiumReading($user_id: Int!, $isbn13: [String!]!, $isbn10: [String!]!) {
  user_books(
    where: {
      user_id: { _eq: $user_id }
      status_id: { _eq: 2 }
      book: { editions: { _or: [{ isbn_13: { _in: $isbn13 } }, { isbn_10: { _in: $isbn10 } }] } }
    }
  ) {
    book {
      pages
      editions(where: { _or: [{ isbn_13: { _in: $isbn13 } }, { isbn_10: { _in: $isbn10 } }] }) { isbn_13 isbn_10 }
    }
    edition { pages }
    user_book_reads(where: { finished_at: { _is_null: true } }, order_by: { started_at: desc_nulls_last }, limit: 1) {
      progress_pages
      edition { pages }
    }
  }
}`

type Pages = { pages?: number | null } | null | undefined
type UserBook = {
  book?: { pages?: number | null; editions?: { isbn_13?: string | null; isbn_10?: string | null }[] } | null
  edition?: Pages
  user_book_reads?: { progress_pages?: number | null; edition?: Pages }[]
}

async function graphql<T>(fetchFn: FetchLike, token: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const response = await fetchFn(HARDCOVER, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  })
  const body = (await response.json().catch(() => null)) as { data?: T; errors?: unknown; error?: string } | null
  if (response.status === 403 && body?.error === 'insufficient_scope') throw new HardcoverScopeError()
  if (!response.ok || !body?.data || body.errors) throw new Error(`Hardcover answered ${response.status}`)
  return body.data
}

/**
 * The books the signed-in user is reading in Hardcover that have one of these ISBN-13s,
 * with the page reached in the current read. Read-only: nothing is written to Hardcover.
 */
export async function fetchHardcoverReading(fetchFn: FetchLike, token: string, isbns: readonly string[]): Promise<HardcoverReading[]> {
  if (isbns.length === 0) return []
  const { me } = await graphql<{ me?: { id?: number }[] | { id?: number } }>(fetchFn, token, ME_QUERY)
  const userId = (Array.isArray(me) ? me[0] : me)?.id
  if (typeof userId !== 'number') throw new Error('Hardcover returned no user')
  const isbn10 = isbns.map(isbn10From13).filter((isbn): isbn is string => isbn !== null)
  const { user_books: userBooks = [] } = await graphql<{ user_books?: UserBook[] }>(fetchFn, token, READING_QUERY, {
    user_id: userId,
    isbn13: [...isbns],
    isbn10,
  })
  return userBooks.flatMap((userBook) => {
    const read = userBook.user_book_reads?.[0]
    if (typeof read?.progress_pages !== 'number') return []
    const editionIsbns = (userBook.book?.editions ?? [])
      .flatMap((edition) => [edition.isbn_13, toIsbn13(edition.isbn_10)])
      .filter((isbn): isbn is string => typeof isbn === 'string' && isbn.length === 13)
    return [
      {
        isbns: [...new Set(editionIsbns)],
        page: read.progress_pages,
        pages: read.edition?.pages ?? userBook.edition?.pages ?? userBook.book?.pages ?? null,
      },
    ]
  })
}
