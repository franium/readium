import type { Book } from '../library/book.ts'
import { isbn10From13, toIsbn13 } from '../search/isbn.ts'

/**
 * A book the user is reading in Hardcover: the ISBN-13s of its editions that Readium asked about,
 * its title and authors, the page reached and that edition's length.
 */
export type HardcoverReading = { isbns: string[]; title: string | null; authors: string[]; page: number; pages: number | null }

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

/** Lowercase words without accents or punctuation: "Cien Años, de soledad" → "cien anos de soledad". */
function words(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** The title without subtitle, edition note or translated title: "La carretera / The Road" → "la carretera". */
const mainTitle = (title: string) => words(title.split(/\s*[:/(]/)[0] ?? '')

/** A name whatever its order: "Herbert Frank" and "Frank Herbert" are the same author. */
const nameKey = (name: string) => words(name).split(' ').sort().join(' ')

/**
 * Same title, or the same once one side drops its subtitle ("Dune (Spanish edition)" and "Dune").
 * Both cut is not enough: "Saga: Volume 1" and "Saga: Volume 2" would match.
 */
function sameTitle(a: string, b: string): boolean {
  const [fullA, fullB] = [words(a), words(b)]
  if (!fullA || !fullB) return false
  return fullA === fullB || mainTitle(a) === fullB || fullA === mainTitle(b)
}

/** Same work by title and author, for when Hardcover holds the book under another edition's ISBNs. */
function sameWork(book: Book, reading: HardcoverReading): boolean {
  if (!reading.title || !mainTitle(book.title) || !sameTitle(book.title, reading.title)) return false
  const authors = new Set(reading.authors.map(nameKey))
  return book.authors.some((author) => authors.has(nameKey(author)))
}

/**
 * Pages to move forward with what the user read elsewhere (Readest syncs to Hardcover).
 * Only books already on the reading shelf, matched by ISBN or, when no edition shares it, by title and author.
 * Progress never goes backwards.
 */
export function planProgressUpdates(books: readonly Book[], readings: readonly HardcoverReading[]): ProgressUpdate[] {
  const updates: ProgressUpdate[] = []
  const started = readings.filter((reading) => reading.page > 0)
  for (const book of books) {
    if (book.shelf !== 'reading') continue
    const isbn = book.isbn
    const byIsbn = isbn ? started.filter((reading) => reading.isbns.includes(isbn)) : []
    const matches = byIsbn.length > 0 ? byIsbn : started.filter((reading) => sameWork(book, reading))
    const page = matches.reduce((furthest, reading) => Math.max(furthest, pageFor(book, reading)), 0)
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

export type FetchLike = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

const HARDCOVER = 'https://api.hardcover.app/v1/graphql'

// Only the user's id: `read:me:content` gives it without the email.
const ME_QUERY = 'query ReadiumMe { me { id } }'

// Status 2 is "Currently Reading": all of them, since a book may only match by title. Editions are narrowed
// to the ISBNs Readium holds. A single top-level field costs one token of the user's burst limit.
const READING_QUERY = `query ReadiumReading($user_id: Int!, $isbn13: [String!]!, $isbn10: [String!]!) {
  user_books(where: { user_id: { _eq: $user_id }, status_id: { _eq: 2 } }, order_by: { updated_at: desc }, limit: 50) {
    book {
      title
      pages
      cached_contributors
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
  book?: {
    title?: string | null
    pages?: number | null
    cached_contributors?: HardcoverContributor[] | null
    editions?: { isbn_13?: string | null; isbn_10?: string | null }[]
  } | null
  edition?: Pages
  user_book_reads?: { progress_pages?: number | null; edition?: Pages }[]
}

/** One GraphQL request to Hardcover with the user's token. */
export async function graphql<T>(fetchFn: FetchLike, token: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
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

/** The signed-in user's Hardcover id (`read:me:content`, no email). */
export async function hardcoverUserId(fetchFn: FetchLike, token: string): Promise<number> {
  const { me } = await graphql<{ me?: { id?: number }[] | { id?: number } }>(fetchFn, token, ME_QUERY)
  const userId = (Array.isArray(me) ? me[0] : me)?.id
  if (typeof userId !== 'number') throw new Error('Hardcover returned no user')
  return userId
}

export type HardcoverContributor = { author?: { name?: string | null } | null; contribution?: string | null }

/** Credited authors only: translators and narrators would make title matching too loose. */
export function creditedAuthors(contributors: readonly HardcoverContributor[] | null | undefined): string[] {
  return (contributors ?? [])
    .filter((c) => !c.contribution || /^author$/i.test(c.contribution))
    .map((c) => c.author?.name)
    .filter((name): name is string => typeof name === 'string' && name.length > 0)
}

/**
 * The books the signed-in user is reading in Hardcover, with the page reached in the current read and
 * which of these ISBN-13s their editions carry. Read-only: nothing is written to Hardcover.
 */
export async function fetchHardcoverReading(fetchFn: FetchLike, token: string, isbns: readonly string[]): Promise<HardcoverReading[]> {
  const userId = await hardcoverUserId(fetchFn, token)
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
    const authors = creditedAuthors(userBook.book?.cached_contributors)
    return [
      {
        isbns: [...new Set(editionIsbns)],
        title: userBook.book?.title ?? null,
        authors,
        page: read.progress_pages,
        pages: read.edition?.pages ?? userBook.edition?.pages ?? userBook.book?.pages ?? null,
      },
    ]
  })
}
