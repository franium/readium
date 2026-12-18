import { useEffect, useState } from 'react'
import type { BookInfo } from '@/library/book'
import { createRatingClient, pickRating, type CommunityRating } from './community-rating'
import { hardcoverSession } from './hardcover-auth'
import { searchClient } from './useBookSearch'

const ratingClient = createRatingClient((url, init) => fetch(url, init), {
  googleApiKey: process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY,
  hardcover: hardcoverSession,
})

/** Other readers' average for the book; null while loading, when unknown or when the lookup fails. */
export function useCommunityRating(book: BookInfo | undefined): CommunityRating | null {
  const [result, setResult] = useState<{ id: string; rating: CommunityRating | null } | null>(null)
  const id = book?.id
  const isbn = book?.isbn

  useEffect(() => {
    if (!book) return
    const controller = new AbortController()
    ratingClient
      .lookup(book, controller.signal)
      .then((rating) => setResult({ id: book.id, rating }))
      .catch(() => {
        // Offline or quota: the screen simply shows no community rating.
      })
    return () => controller.abort()
    // Only a different book (or a newly known ISBN) needs a new lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isbn])

  return result && result.id === id ? result.rating : null
}

/**
 * Ratings for a list of results: the ones that came with the search, then Hardcover's when it is connected.
 * Switched off, it shows none and asks for none.
 */
export function useResultRatings(results: BookInfo[], enabled: boolean): (id: string) => CommunityRating | null {
  const [hardcover, setHardcover] = useState<ReadonlyMap<string, CommunityRating>>(new Map())

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    ratingClient
      .lookupList(results, controller.signal)
      .then((ratings) => {
        if (!controller.signal.aborted) setHardcover(ratings)
      })
      .catch(() => {
        // Offline or quota: the list keeps the ratings it already has.
      })
    return () => controller.abort()
  }, [results, enabled])

  return (id) => (enabled ? pickRating([hardcover.get(id) ?? null, searchClient.rating(id)]) : null)
}
