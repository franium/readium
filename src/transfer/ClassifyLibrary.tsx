import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useLibrary, useSettings } from '@/library/LibraryProvider'
import { numberedFacts } from '@/library/series-numbering'
import { fetchBookFacts } from '@/search/book-facts'
import { hardcoverSession } from '@/search/hardcover-auth'
import { createHardcoverSeriesClient } from '@/search/hardcover-series'
import { getJson } from '@/search/open-library-client'
import { fetchSeriesNames } from '@/search/series-name'
import { ratingClient } from '@/search/useCommunityRating'
import { classifyLibrary } from './classify'
import { translateSeries } from './translate-series'

const hardcover = createHardcoverSeriesClient((url, init) => fetch(url, init), hardcoverSession)

/** Lets the first screen settle, and gathers the books of an import into one run. */
const SETTLE_MS = 3000

/**
 * Keeps other readers' ratings of the library, finds the series and topics of the books that lack them, and the Spanish names of the series,
 * while the app is open: when it opens or comes back, and after adding books. Renders nothing.
 */
export function ClassifyLibrary() {
  const library = useLibrary()
  const settings = useSettings()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let running = false
    let mounted = true
    let count = library.getSnapshot().length
    const active = () => mounted && AppState.currentState === 'active'

    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        if (running || !active()) return
        running = true
        // First: it takes a few requests, where the rest goes book by book.
        await ratingClient.prefetch(library.getSnapshot(), active).catch(() => {
          // Offline or quota: each page asks for its own.
        })
        await classifyLibrary(library, { fetchFacts: async (book) => numberedFacts(settings, await fetchBookFacts(book, getJson, hardcover.work)), active })
        await translateSeries(library, settings, { fetchNames: (key) => fetchSeriesNames(key, getJson), active })
        running = false
      }, SETTLE_MS)
    }

    schedule()
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') schedule()
    })
    const unsubscribe = library.subscribe(() => {
      const next = library.getSnapshot().length
      if (next > count) schedule()
      count = next
    })
    return () => {
      mounted = false
      clearTimeout(timer)
      appState.remove()
      unsubscribe()
    }
  }, [library, settings])
  return null
}
