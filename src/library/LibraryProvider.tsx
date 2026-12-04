import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Book } from './book'
import { createLibraryStore, type LibraryStore } from './library-store'
import { openSqliteLibrary } from './sqlite-port'

type LibraryContextValue = { store: LibraryStore; ready: boolean }

const LibraryContext = createContext<LibraryContextValue | null>(null)

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LibraryContextValue | null>(null)

  useEffect(() => {
    let cancelled = false
    openSqliteLibrary()
      .then(async (port) => {
        const store = createLibraryStore(port)
        await store.load()
        if (!cancelled) setState({ store, ready: true })
      })
      .catch((error: unknown) => {
        console.warn('[library] failed to open database', error)
        // Keep the app usable in memory if storage is unavailable.
        if (!cancelled) {
          const store = createLibraryStore({
            loadAll: async () => [],
            save: async () => {},
            saveMany: async () => {},
            remove: async () => {},
          })
          setState({ store, ready: true })
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return <LibraryContext.Provider value={state}>{children}</LibraryContext.Provider>
}

export function useLibraryReady(): boolean {
  return useContext(LibraryContext)?.ready ?? false
}

export function useLibrary(): LibraryStore {
  const value = useContext(LibraryContext)
  if (!value) throw new Error('useLibrary must be used once the library is ready')
  return value.store
}

export function useBooks(): Book[] {
  const store = useLibrary()
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

export function useBook(id: string | undefined): Book | undefined {
  const books = useBooks()
  return useMemo(() => (id ? books.find((b) => b.id === id) : undefined), [books, id])
}
