import { isValidRating, SHELVES, type Book, type Shelf } from '../library/book.ts'

const FORMAT = 'readium-backup'
const VERSION = 1

export class BackupError extends Error {
  override name = 'BackupError'
}

export function serializeBackup(books: readonly Book[], now: number): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now, books })
}

export function backupFileName(now: number): string {
  const d = new Date(now)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `readium-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`
}

type Json = Record<string, unknown>

const isString = (v: unknown): v is string => typeof v === 'string'
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const orNull = <T>(guard: (v: unknown) => v is T) => (v: unknown): v is T | null => v === null || guard(v)

function toBook(raw: unknown, index: number): Book {
  const fail = (field: string): never => {
    throw new BackupError(`Book ${index + 1} has an invalid ${field}`)
  }
  if (typeof raw !== 'object' || raw === null) fail('record')
  const b = raw as Json
  if (!isString(b.id) || b.id === '') fail('id')
  if (!isString(b.title)) fail('title')
  if (!Array.isArray(b.authors) || !b.authors.every(isString)) fail('authors')
  if (!orNull(isString)(b.coverUrl)) fail('coverUrl')
  if (!orNull(isNumber)(b.publishedYear)) fail('publishedYear')
  if (!orNull(isNumber)(b.pageCount)) fail('pageCount')
  if (!orNull(isString)(b.description)) fail('description')
  if (!(SHELVES as readonly unknown[]).includes(b.shelf)) fail('shelf')
  if (!(b.rating === null || (isNumber(b.rating) && isValidRating(b.rating)))) fail('rating')
  if (!isNumber(b.addedAt)) fail('addedAt')
  if (!isNumber(b.updatedAt)) fail('updatedAt')
  if (!orNull(isNumber)(b.startedAt)) fail('startedAt')
  if (!orNull(isNumber)(b.finishedAt)) fail('finishedAt')
  // Added after version 1 shipped: older backups do not have them.
  const currentPage = b.currentPage ?? null
  const notes = b.notes ?? null
  if (!(currentPage === null || (Number.isInteger(currentPage) && (currentPage as number) >= 0))) fail('currentPage')
  if (!orNull(isString)(notes)) fail('notes')

  // Rebuild the record so unknown fields never reach storage.
  return {
    id: b.id as string,
    title: b.title as string,
    authors: b.authors as string[],
    coverUrl: b.coverUrl as string | null,
    publishedYear: b.publishedYear as number | null,
    pageCount: b.pageCount as number | null,
    description: b.description as string | null,
    shelf: b.shelf as Shelf,
    rating: b.rating as number | null,
    addedAt: b.addedAt as number,
    updatedAt: b.updatedAt as number,
    startedAt: b.startedAt as number | null,
    finishedAt: b.finishedAt as number | null,
    currentPage: currentPage as number | null,
    notes: notes as string | null,
  }
}

/** Parses a backup file. Any invalid book rejects the whole file, so nothing partial is restored. */
export function parseBackup(text: string): Book[] {
  let doc: unknown
  try {
    doc = JSON.parse(text)
  } catch {
    throw new BackupError('The file is not valid JSON')
  }
  if (typeof doc !== 'object' || doc === null || (doc as Json).format !== FORMAT) {
    throw new BackupError('The file is not a Readium backup')
  }
  const { version, books } = doc as Json
  if (version !== VERSION) throw new BackupError(`Unsupported backup version ${String(version)}`)
  if (!Array.isArray(books)) throw new BackupError('The backup has no book list')
  return books.map(toBook)
}
