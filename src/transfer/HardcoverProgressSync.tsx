import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useLibrary } from '@/library/LibraryProvider'
import { hardcoverSession, LIBRARY_SCOPE } from '@/search/hardcover-auth'
import { useSnackbar } from '@/ui/Snackbar'
import { fetchHardcoverReading, planProgressUpdates } from './hardcover-progress'

/** Hardcover is asked at most this often, so switching apps back and forth costs nothing. */
const MIN_INTERVAL_MS = 5 * 60_000

/**
 * Brings reading progress from Hardcover (where Readest syncs it) when the app opens or comes back,
 * and right after connecting. Only moves books already on the reading shelf forward. Renders nothing.
 */
export function HardcoverProgressSync() {
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const running = useRef(false)
  const lastRunAt = useRef(0)

  useEffect(() => {
    const sync = async (force = false) => {
      if (running.current || (!force && Date.now() - lastRunAt.current < MIN_INTERVAL_MS)) return
      running.current = true
      lastRunAt.current = Date.now()
      try {
        if (!(await hardcoverSession.grantedScopes()).includes(LIBRARY_SCOPE)) return
        const reading = library.getSnapshot().filter((book) => book.shelf === 'reading')
        if (reading.length === 0) return
        const isbns = reading.map((book) => book.isbn).filter((isbn): isbn is string => Boolean(isbn))
        const token = await hardcoverSession.accessToken()
        if (!token) return
        const readings = await fetchHardcoverReading((url, init) => fetch(url, init), token, isbns)
        // Planned on a fresh snapshot: the user may have moved a book while Hardcover answered.
        const updates = planProgressUpdates(library.getSnapshot(), readings)
        for (const { id, page } of updates) library.setCurrentPage(id, page)
        if (updates.length > 0) {
          showSnackbar(
            updates.length === 1
              ? 'Progreso de lectura actualizado desde Hardcover.'
              : `Progreso de lectura actualizado desde Hardcover en ${updates.length} libros.`,
          )
        }
      } catch (error) {
        // Offline, expired permission or Hardcover down: the library stays as it was.
        if (__DEV__) console.warn('Hardcover progress sync failed:', error instanceof Error ? error.message : error)
      } finally {
        running.current = false
      }
    }

    void sync()
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync()
    })
    const unsubscribe = hardcoverSession.subscribe((connected) => {
      if (connected) void sync(true)
    })
    return () => {
      appState.remove()
      unsubscribe()
    }
  }, [library, showSnackbar])

  return null
}
