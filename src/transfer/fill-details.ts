import { useEffect } from 'react'
import { needsDetails } from '@/library/book'
import { useLibrary } from '@/library/LibraryProvider'
import type { LibraryStore } from '@/library/library-store'
import { searchClient } from '@/search/useBookSearch'
import { coverFinder } from '@/search/useMissingCover'
import { enrichBooks } from './enrich'

/** Books already looked up this session, so a miss is not retried on every visit. */
const attempted = new Set<string>()

/** Fills covers and synopses for the given books, one lookup at a time. Resolves with the count filled. */
export function fillDetailsInBackground(library: LibraryStore, ids: readonly string[]): Promise<number> {
  const books = ids
    .filter((id) => !attempted.has(id))
    .map((id) => library.get(id))
    .filter((book) => book !== undefined)
  for (const book of books) attempted.add(book.id)
  return enrichBooks(books, {
    search: (query) => searchClient.search(query),
    findCover: (book) => coverFinder.find(book),
    apply: (id, info) => library.fillDetails(id, info),
  })
}

/** On a book's screen, looks up a missing cover or synopsis once (books from an import or a restore). */
export function useFillMissingDetails(id: string | undefined, missing: boolean) {
  const library = useLibrary()
  useEffect(() => {
    if (id && missing) void fillDetailsInBackground(library, [id])
  }, [id, missing, library])
}

export { needsDetails }
