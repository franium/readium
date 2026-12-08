/**
 * Whether the phone is actually keeping the user's changes:
 * - ok: every write reached SQLite.
 * - write-failed: at least one change only lives in memory (it is lost if the app closes).
 * - memory-only: the database could not be opened; nothing is being saved.
 */
export type StorageStatus = 'ok' | 'write-failed' | 'memory-only'

export type StorageHealth = ReturnType<typeof createStorageHealth>

export function createStorageHealth(initial: StorageStatus = 'ok') {
  let status = initial
  const listeners = new Set<() => void>()

  function set(next: StorageStatus) {
    // A memory-only session never becomes healthy by itself.
    if (status === next || status === 'memory-only') return
    status = next
    for (const listener of listeners) listener()
  }

  return {
    getSnapshot: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** A write failed: the change is kept in memory only. */
    reportFailure(scope: string, error: unknown) {
      console.warn(`[${scope}] persist failed`, error)
      set('write-failed')
    },
    /** A full re-save succeeded, so memory and storage agree again. */
    reportRecovered: () => set('ok'),
  }
}
