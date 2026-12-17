import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useLibrary } from '@/library/LibraryProvider'
import { fetchCatalogFacts } from '@/search/catalog-facts'
import { getJson } from '@/search/open-library-client'
import { classifyLibrary } from './classify'

/** Lets the first screen settle, and gathers the books of an import into one run. */
const SETTLE_MS = 3000

/**
 * Finds the series and topics of the books that lack them while the app is open: when it opens or
 * comes back, and after adding books. Renders nothing.
 */
export function ClassifyLibrary() {
  const library = useLibrary()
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
        await classifyLibrary(library, { fetchFacts: (book) => fetchCatalogFacts(book, getJson), active })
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
  }, [library])
  return null
}
