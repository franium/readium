import { useEffect, useMemo, useState } from 'react'
import type { BookInfo } from '@/library/book'
import { createRatingClient, pickRating, type CommunityRating } from './community-rating'
import { hardcoverSession } from './hardcover-auth'
import { ratingStore } from './rating-store'
import { searchClient } from './useBookSearch'

export const ratingClient = createRatingClient((url, init) => fetch(url, init), {
  googleApiKey: process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY,
  hardcover: hardcoverSession,
  store: ratingStore,
})

/** The rating the results of a search showed for the book, in any of its editions. */
const listedRating = (book: BookInfo): CommunityRating | null =>
  pickRating([book, ...searchClient.editionsOf(book)].flatMap((edition) => [ratingClient.heard(edition), searchClient.rating(edition.id)]))

/** Other readers' average for the book; null while loading, when unknown or when the lookup fails, unless it was kept from before. */
export function useCommunityRating(book: BookInfo | undefined): CommunityRating | null {
  const [result, setResult] = useState<{ id: string; rating: CommunityRating | null } | null>(null)
  const id = book?.id
  const isbn = book?.isbn
  // Only a different book (or a newly known ISBN) needs a new lookup.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const listed = useMemo(() => (book ? listedRating(book) : null), [id, isbn])

  useEffect(() => {
    if (!book) return
    const controller = new AbortController()
    ratingClient
      .lookup(book, controller.signal, (rating) => setResult({ id: book.id, rating }), listed)
      .then((rating) => setResult({ id: book.id, rating }))
      .catch(() => {
        // Offline or quota: the screen keeps what it has, if anything.
      })
    return () => controller.abort()
    // Only a different book (or a newly known ISBN) needs a new lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isbn])

  return result && result.id === id ? result.rating : listed
}

/** Time the list has to stay still before asking book by book: typing and scrolling must not spend requests. */
const SETTLE_MS = 600

type ListOptions = {
  enabled: boolean
  /** A newer search is on its way, so these results are about to go. */
  searching: boolean
  /** Ids of the results on screen. */
  visible: readonly string[]
}

/**
 * Ratings for a list of results: the ones that came with the search, then Hardcover's when it is connected,
 * first for the whole list by ISBN and then, for those on screen still without one, by title.
 * Switched off, it shows none and asks for none.
 */
export function useResultRatings(results: BookInfo[], { enabled, searching, visible }: ListOptions): (id: string) => CommunityRating | null {
  const [hardcover, setHardcover] = useState<ReadonlyMap<string, CommunityRating>>(new Map())
  /** The results Hardcover has already answered for by ISBN. */
  const [listed, setListed] = useState<BookInfo[] | null>(null)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    ratingClient
      .lookupList(results, controller.signal)
      .then((ratings) => {
        if (controller.signal.aborted) return
        setHardcover((known) => new Map([...known, ...ratings]))
        setListed(results)
      })
      .catch(() => {
        // Offline or quota: the list keeps the ratings it already has.
      })
    return () => controller.abort()
  }, [results, enabled])

  useEffect(() => {
    if (!enabled || searching || listed !== results) return
    const missing = results.filter((book) => visible.includes(book.id) && !hardcover.has(book.id))
    if (missing.length === 0) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      ratingClient
        .lookupMissing(missing, (id, rating) => setHardcover((known) => new Map(known).set(id, rating)), controller.signal)
        .catch(() => {
          // No session: the list keeps the ratings it already has.
        })
    }, SETTLE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // Not `hardcover`: each rating found would start the round again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, listed, enabled, searching, visible])

  return (id) => (enabled ? pickRating([hardcover.get(id) ?? null, searchClient.rating(id)]) : null)
}
