import { bookKey, type Book, type Shelf } from '../library/book.ts'
import { toIsbn13 } from '../search/isbn.ts'
import { parseCsv } from './csv.ts'

export class GoodreadsImportError extends Error {
  override name = 'GoodreadsImportError'
}

const REQUIRED = ['Book Id', 'Title', 'Author', 'Exclusive Shelf'] as const

const SHELF_MAP: Record<string, Shelf> = {
  read: 'read',
  'currently-reading': 'reading',
  'to-read': 'want',
}

/** Goodreads writes ISBNs as Excel formulas: ="0441013597". */
function cleanIsbn(value: string | undefined): string | null {
  const digits = value?.replace(/[="\s]/g, '') ?? ''
  return /^[\dX]{10,13}$/i.test(digits) ? digits : null
}

/** "2024/03/10" -> local noon of that day, so it never shifts across midnight. */
function parseDate(value: string | undefined): number | null {
  const match = value?.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
  if (!match) return null
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12).getTime()
}

function parseInteger(value: string | undefined): number | null {
  const n = Number.parseInt(value ?? '', 10)
  return Number.isFinite(n) && n > 0 ? n : null
}

function splitAuthors(main: string | undefined, additional: string | undefined): string[] {
  return [main ?? '', ...(additional ?? '').split(',')].map((a) => a.trim()).filter(Boolean)
}

export type GoodreadsImport = { books: Book[]; skipped: number }

/** Maps a Goodreads "Export Library" CSV to books. Rows on custom exclusive shelves, incomplete rows
 * and repeated ids are skipped and counted. */
export function parseGoodreadsExport(text: string): GoodreadsImport {
  const [header, ...rows] = parseCsv(text)
  if (!header || REQUIRED.some((column) => !header.includes(column))) {
    throw new GoodreadsImportError('This file is not a Goodreads library export')
  }
  const index = new Map(header.map((column, i) => [column, i]))
  const books: Book[] = []
  const seen = new Set<string>()
  let skipped = 0

  for (const cells of rows) {
    const get = (column: string) => {
      const i = index.get(column)
      return i === undefined ? undefined : cells[i]?.trim()
    }
    const id = get('Book Id')
    const title = get('Title')
    const shelf = SHELF_MAP[get('Exclusive Shelf') ?? '']
    if (!id || !title || !shelf || seen.has(id)) {
      skipped += 1
      continue
    }
    seen.add(id)
    const rating = parseInteger(get('My Rating'))
    const addedAt = parseDate(get('Date Added')) ?? 0
    const finishedAt = shelf === 'read' ? parseDate(get('Date Read')) : null
    const isbn = cleanIsbn(get('ISBN13')) ?? cleanIsbn(get('ISBN'))

    books.push({
      id: `gr:${id}`,
      title,
      authors: splitAuthors(get('Author'), get('Additional Authors')),
      coverUrl: isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false` : null,
      publishedYear: parseInteger(get('Original Publication Year')) ?? parseInteger(get('Year Published')),
      pageCount: parseInteger(get('Number of Pages')),
      description: null,
      shelf,
      rating: rating !== null && rating <= 5 ? rating : null,
      addedAt,
      startedAt: null,
      finishedAt,
      currentPage: null,
      notes: null,
      pastReads: [],
      isbn: toIsbn13(isbn),
      // Goodreads' own dates, so edits made later in Readium win on a re-import.
      updatedAt: Math.max(addedAt, finishedAt ?? 0),
    })
  }
  return { books, skipped }
}

/**
 * Drops imported books the library already has under another id (e.g. added from search),
 * matched by ISBN or by title and first author. Books with the same id stay so a re-import can update them.
 */
export function withoutKnownBooks(imported: readonly Book[], library: readonly Book[]): Book[] {
  const ids = new Set(library.map((b) => b.id))
  const others = library.filter((b) => !b.id.startsWith('gr:'))
  const keys = new Set(others.map(bookKey))
  const isbns = new Set(others.map((b) => b.isbn).filter((isbn) => isbn !== null))
  return imported.filter(
    (book) => ids.has(book.id) || (!keys.has(bookKey(book)) && !(book.isbn !== null && isbns.has(book.isbn))),
  )
}
