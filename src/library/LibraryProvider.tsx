import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Book } from './book'
import { createLibraryStore, type LibraryStore } from './library-store'
import { createSettingsStore, type SettingsStore } from './settings-store'
import { openSqliteStorage } from './sqlite-port'

type LibraryContextValue = { store: LibraryStore; settings: SettingsStore; ready: boolean }

const LibraryContext = createContext<LibraryContextValue | null>(null)

function inMemoryStores(): LibraryContextValue {
  const store = createLibraryStore({
    loadAll: async () => [],
    save: async () => {},
    saveMany: async () => {},
    remove: async () => {},
  })
  const settings = createSettingsStore({ loadAll: async () => ({}), set: async () => {}, remove: async () => {} })
  return { store, settings, ready: true }
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LibraryContextValue | null>(null)

  useEffect(() => {
    let cancelled = false
    openSqliteStorage()
      .then(async (ports) => {
        const store = createLibraryStore(ports.library)
        const settings = createSettingsStore(ports.settings)
        await Promise.all([store.load(), settings.load()])
        if (!cancelled) setState({ store, settings, ready: true })
      })
      .catch((error: unknown) => {
        console.warn('[library] failed to open database', error)
        // Keep the app usable in memory if storage is unavailable.
        if (!cancelled) setState(inMemoryStores())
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

function useStores(): LibraryContextValue {
  const value = useContext(LibraryContext)
  if (!value) throw new Error('Library stores are used once the library is ready')
  return value
}

export function useLibrary(): LibraryStore {
  return useStores().store
}

export function useBooks(): Book[] {
  const store = useLibrary()
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

export function useBook(id: string | undefined): Book | undefined {
  const books = useBooks()
  return useMemo(() => (id ? books.find((b) => b.id === id) : undefined), [books, id])
}

/** The reading goal for a year, and a setter (null clears it). */
export function useGoal(year: number): [number | null, (goal: number | null) => void] {
  const { settings } = useStores()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  return [settings.goal(year), (goal) => settings.setGoal(year, goal)]
}
