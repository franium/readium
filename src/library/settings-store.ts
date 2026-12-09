import { isValidGoal } from './book.ts'

/** Persistence port for small key/value settings. */
export type SettingsPort = {
  loadAll: () => Promise<Record<string, string>>
  set: (key: string, value: string) => Promise<void>
  remove: (key: string) => Promise<void>
}

export type SettingsStore = ReturnType<typeof createSettingsStore>

export const goalKey = (year: number) => `goal:${year}`

/** When the user last exported a backup, and when they last snoozed the reminder (epoch ms). */
export const LAST_BACKUP_KEY = 'backup:lastExportAt'
export const BACKUP_SNOOZE_KEY = 'backup:reminderSnoozedAt'

/** Local-first settings, same model as the library store: memory first, writes queued. */
export function createSettingsStore(
  port: SettingsPort,
  onPersistError: (error: unknown) => void = (error) => console.warn('[settings] persist failed', error),
) {
  let values = new Map<string, string>()
  let version = 0
  const listeners = new Set<() => void>()
  let writes: Promise<void> = Promise.resolve()
  const pendingRemovals = new Set<string>()

  function commit(next: Map<string, string>) {
    values = next
    version += 1
    for (const listener of listeners) listener()
  }

  function persist(task: () => Promise<void>) {
    writes = writes.then(task).catch(onPersistError)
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
        pendingRemovals.add(key)
        persist(async () => {
          await port.remove(key)
          pendingRemovals.delete(key)
        })
      } else {
        next.set(key, String(goal))
        pendingRemovals.delete(key)
        commit(next)
        persist(() => port.set(key, String(goal)))
      }
    },
    /** A stored timestamp, or null. */
    time(key: string): number | null {
      const value = Number(values.get(key))
      return Number.isFinite(value) && value > 0 ? value : null
    },
    setTime(key: string, time: number) {
      const next = new Map(values)
      next.set(key, String(time))
      pendingRemovals.delete(key)
      commit(next)
      persist(() => port.set(key, String(time)))
    },
    /** A stored text value, or null. */
    text(key: string): string | null {
      return values.get(key) ?? null
    },
    setText(key: string, value: string) {
      const next = new Map(values)
      next.set(key, value)
      pendingRemovals.delete(key)
      commit(next)
      persist(() => port.set(key, value))
    },
    /** Removes a stored value of any kind. */
    clear(key: string) {
      if (!values.has(key)) return
      const next = new Map(values)
      next.delete(key)
      commit(next)
      pendingRemovals.add(key)
      persist(async () => {
        await port.remove(key)
        pendingRemovals.delete(key)
      })
    },
    /** Every yearly goal, by year ("2026" -> 24), for backups. */
    goals(): Record<string, number> {
      const goals: Record<string, number> = {}
      for (const [key, value] of values) {
        const year = key.match(/^goal:(\d{4})$/)?.[1]
        const goal = Number(value)
        if (year && isValidGoal(goal)) goals[year] = goal
      }
      return goals
    },
    /** Restores goals from a backup for the years without one; never overwrites. Returns how many were added. */
    restoreGoals(goals: Record<string, number>): number {
      const next = new Map(values)
      const added: [string, string][] = []
      for (const [year, goal] of Object.entries(goals)) {
        const key = goalKey(Number(year))
        if (next.has(key) || !isValidGoal(goal)) continue
        next.set(key, String(goal))
        added.push([key, String(goal)])
      }
      if (added.length > 0) {
        commit(next)
        persist(async () => {
          for (const [key, value] of added) await port.set(key, value)
        })
      }
      return added.length
    },
    /** Writes every setting again (after a failed write). Rejects if it fails again. */
    async resaveAll() {
      await writes
      for (const [key, value] of values) await port.set(key, value)
      for (const key of [...pendingRemovals]) {
        await port.remove(key)
        pendingRemovals.delete(key)
      }
    },
    flush: () => writes,
  }
}
