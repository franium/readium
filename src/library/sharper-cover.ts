import { largeCoverUrl, type Book } from './book.ts'

/** Narrower than this, a cover looks blurred where it shows large: on the page of the book. */
export const SHARP_WIDTH = 400

/** Open Library's large cover of an edition; `default=false` answers "not found" instead of a blank picture. */
export const isbnCoverUrl = (isbn: string) => `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`

/** Where the book's checked cover is remembered, so that it is not looked at again. */
export const sharperCoverKey = (id: string) => `cover:checked:${id}`

/** The other cover worth trying for a book, or null: one the reader chose, or none to try. */
export function sharperCandidate(book: Pick<Book, 'coverUrl' | 'isbn'>): string | null {
  if (!book.isbn || book.coverUrl?.startsWith('data:')) return null
  const candidate = isbnCoverUrl(book.isbn)
  return largeCoverUrl(book.coverUrl) === candidate ? null : candidate
}

const COVER_PREFIX = 'cover:checked:'

/** The books whose cover the reader chose by hand. */
export const keptCovers = (settings: { keysWithPrefix: (prefix: string) => string[]; text: (key: string) => string | null }): string[] =>
  settings.keysWithPrefix(COVER_PREFIX).filter((id) => settings.text(sharperCoverKey(id)) === 'kept')

/** Remembers that the reader chose the cover of a book. */
export const keepCover = (settings: { setText: (key: string, value: string) => void }, id: string) => settings.setText(sharperCoverKey(id), 'kept')

type Load = (url: string) => Promise<{ width: number }>

/**
 * The address of a sharper cover than the book has, or null when there is none. Rejects when it
 * cannot tell, such as offline, so that it is tried again another day.
 */
export async function findSharperCover(book: Pick<Book, 'coverUrl' | 'isbn'>, load: Load): Promise<string | null> {
  const candidate = sharperCandidate(book)
  if (!candidate) return null
  const current = largeCoverUrl(book.coverUrl)
  const width = current ? (await load(current)).width : 0
  if (width >= SHARP_WIDTH) return null
  const found = await load(candidate).catch(() => null)
  return found && found.width > width ? candidate : null
}
