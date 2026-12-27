import { normalizeKey, type BookInfo } from '../library/book.ts'

type Authored = Pick<BookInfo, 'title' | 'authors'>

/** The words of a name in any order: "King, Stephen" is "Stephen King". */
const nameKey = (name: string) => normalizeKey(name).split(' ').sort().join(' ')

/**
 * The results in the catalogue's order, but first those by an author of the library. Only the ones with
 * every word typed in the title or the author, the last perhaps half typed: a catalogue also sends books
 * that merely mention it, and those stay where they were.
 */
export function knownAuthorsFirst<T extends Authored>(results: readonly T[], library: readonly Authored[], query: string): T[] {
  const known = new Set(library.flatMap((book) => book.authors.map(nameKey)))
  known.delete('')
  const typed = normalizeKey(query).split(' ').filter(Boolean)
  const comesFirst = (result: T) => {
    if (!result.authors.some((author) => known.has(nameKey(author)))) return false
    const words = normalizeKey([result.title, ...result.authors].join(' ')).split(' ')
    return typed.every((part) => words.some((word) => word.startsWith(part)))
  }
  const first = new Set(results.filter(comesFirst))
  return [...first, ...results.filter((result) => !first.has(result))]
}
