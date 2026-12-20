import { useEffect, useState } from 'react'
import type { BookInfo } from '@/library/book'
import { createCoverFinder } from './missing-cover'
import { getJson } from './open-library-client'

export const coverFinder = createCoverFinder(getJson)

/** The same book, with a cover from Open Library once found when its own source has none. */
export function useMissingCover<T extends BookInfo | undefined>(book: T): T {
  const [, refresh] = useState(0)
  const id = book?.id
  const missing = book !== undefined && book.coverUrl === null

  useEffect(() => {
    if (!book || !missing || coverFinder.known(book) !== undefined) return
    let current = true
    // Also when none is found: the search list hides books that end up with no cover.
    void coverFinder.find(book).then(() => {
      if (current) refresh((n) => n + 1)
    })
    return () => {
      current = false
    }
    // Only a different book needs a new lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, missing])

  const url = book && missing ? coverFinder.known(book) : null
  return url ? { ...book, coverUrl: url } : book
}

/** True once it is known that neither the book's source nor Open Library has a cover for it. */
export function hasNoCover(book: BookInfo): boolean {
  return book.coverUrl === null && coverFinder.known(book) === null
}
