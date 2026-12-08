import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Book } from './book'
import { createLibraryStore, type LibraryStore } from './library-store'
import { BACKUP_SNOOZE_KEY, createSettingsStore, LAST_BACKUP_KEY, type SettingsStore } from './settings-store'
import { openSqliteStorage } from './sqlite-port'
import { createStorageHealth, type StorageHealth, type StorageStatus } from './storage-health'

type LibraryContextValue = { store: LibraryStore; settings: SettingsStore; health: StorageHealth; ready: boolean }

const LibraryContext = createContext<LibraryContextValue | null>(null)

function inMemoryStores(): LibraryContextValue {
  const health = createStorageHealth('memory-only')
  const store = createLibraryStore({
    loadAll: async () => [],
    save: async () => {},
    saveMany: async () => {},
    remove: async () => {},
  })
  const settings = createSettingsStore({ loadAll: async () => ({}), set: async () => {}, remove: async () => {} })
  return { store, settings, health, ready: true }
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LibraryContextValue | null>(null)

  useEffect(() => {
    let cancelled = false
    openSqliteStorage()
      .then(async (ports) => {
        const health = createStorageHealth()
        const store = createLibraryStore(ports.library, Date.now, (error) => health.reportFailure('library', error))
        const settings = createSettingsStore(ports.settings, (error) => health.reportFailure('settings', error))
        await Promise.all([store.load(), settings.load()])
        if (!cancelled) setState({ store, settings, health, ready: true })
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
  const store = useLibrary()
  // Direct map lookup; the book object only changes when that book changes.
  return useSyncExternalStore(store.subscribe, () => (id ? store.get(id) : undefined))
}

export function useSettings(): SettingsStore {
  return useStores().settings
}

/** Whether changes are being saved, and a retry that re-writes everything in memory. */
export function useStorageStatus(): { status: StorageStatus; retry: () => Promise<boolean> } {
  const { store, settings, health } = useStores()
  const status = useSyncExternalStore(health.subscribe, health.getSnapshot)
  const retry = useCallback(async () => {
    try {
      await store.resaveAll()
      await settings.resaveAll()
      health.reportRecovered()
      return true
    } catch (error) {
      health.reportFailure('retry', error)
      return false
    }
  }, [store, settings, health])
  return { status, retry }
}

/** The reading goal for a year, and a setter (null clears it). */
export function useGoal(year: number): [number | null, (goal: number | null) => void] {
  const { settings } = useStores()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  return [settings.goal(year), (goal) => settings.setGoal(year, goal)]
}

/** Last backup export and reminder snooze, with setters. */
export function useBackupTimes() {
  const { settings } = useStores()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  return {
    lastExportAt: settings.time(LAST_BACKUP_KEY),
    snoozedAt: settings.time(BACKUP_SNOOZE_KEY),
    markExported: (now: number) => settings.setTime(LAST_BACKUP_KEY, now),
    snooze: (now: number) => settings.setTime(BACKUP_SNOOZE_KEY, now),
  }
}
