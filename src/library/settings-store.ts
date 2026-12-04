import { isValidGoal } from './book.ts'

/** Persistence port for small key/value settings. */
export type SettingsPort = {
  loadAll: () => Promise<Record<string, string>>
  set: (key: string, value: string) => Promise<void>
  remove: (key: string) => Promise<void>
}

export type SettingsStore = ReturnType<typeof createSettingsStore>

export const goalKey = (year: number) => `goal:${year}`

/** Local-first settings, same model as the library store: memory first, writes queued. */
export function createSettingsStore(port: SettingsPort) {
  let values = new Map<string, string>()
  let version = 0
  const listeners = new Set<() => void>()
  let writes: Promise<void> = Promise.resolve()

  function commit(next: Map<string, string>) {
    values = next
    version += 1
    for (const listener of listeners) listener()
  }

  function persist(task: () => Promise<void>) {
    writes = writes.then(task).catch((error: unknown) => {
      console.warn('[settings] persist failed', error)
    })
  }

  return {
    async load() {
      commit(new Map(Object.entries(await port.loadAll())))
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** Changes whenever any setting changes, for useSyncExternalStore. */
    getVersion: () => version,
    goal(year: number): number | null {
      const goal = Number(values.get(goalKey(year)))
      return isValidGoal(goal) ? goal : null
    },
    setGoal(year: number, goal: number | null) {
      if (goal !== null && !isValidGoal(goal)) throw new RangeError(`Invalid goal ${goal}`)
      const key = goalKey(year)
      const next = new Map(values)
      if (goal === null) {
        next.delete(key)
        commit(next)
        persist(() => port.remove(key))
      } else {
        next.set(key, String(goal))
        commit(next)
        persist(() => port.set(key, String(goal)))
      }
    },
    flush: () => writes,
  }
}
