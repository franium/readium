import { useEffect, useState } from 'react'
import type { BookInfo } from '@/library/book'
import { createSearchClient } from './book-search'
import { isSearchable, normalizeQuery } from './google-books'

export const searchClient = createSearchClient((url, init) => fetch(url, init), {
  googleApiKey: process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY,
})

const DEBOUNCE_MS = 280

export type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'done'; query: string; results: BookInfo[] }
  | { status: 'error'; query: string }

type Resolved = { key: string; state: SearchState }

/** Debounced search; a newer query aborts the request in flight. `retry` re-runs a failed query. */
export function useBookSearch(query: string): { state: SearchState; retry: () => void } {
  const key = normalizeQuery(query)
  const searchable = isSearchable(query)
  const [attempt, setAttempt] = useState(0)
  const [resolved, setResolved] = useState<Resolved | null>(null)

  useEffect(() => {
    if (!searchable) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchClient
        .search(key, controller.signal)
        .then((results) => setResolved({ key, state: { status: 'done', query: key, results } }))
        .catch((error: unknown) => {
          if (error instanceof Error && error.name === 'AbortError') return
          setResolved({ key, state: { status: 'error', query: key } })
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, searchable, attempt])

  const state: SearchState = !searchable
    ? { status: 'idle' }
    : resolved && resolved.key === key
      ? resolved.state
      : { status: 'loading', query: key }

  return {
    state,
    retry: () => {
      setResolved(null)
      setAttempt((n) => n + 1)
    },
  }
}
