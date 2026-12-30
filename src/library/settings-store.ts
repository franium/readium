import { isValidGoal } from './book.ts'
import { HABITS, isHabitGoal, type Habit, type Habits } from './habits.ts'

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

/** Light, dark, or whatever the phone uses. */
export type Appearance = 'auto' | 'light' | 'dark'

/** How Biblioteca shows its shelves: covers, or rows with author and year. */
export type LibraryView = 'grid' | 'list'

/** A day the reader said they read on, by its local date ("2026-12-17"). */
const DAY_READ_PREFIX = 'day-read:'

const HABIT_PREFIX = 'habit:'

const APPEARANCE_KEY = 'appearance'
const LIBRARY_VIEW_KEY = 'library:view'
const SEARCH_RATINGS_KEY = 'search:ratings'
const WIDGET_TINT_KEY = 'widget:tint'
const CHEERS_KEY = 'cheers'
const CHEERED_KEY = 'cheers:last'
const READER_NAME_KEY = 'reader:name'
const READER_PHOTO_KEY = 'reader:photo'

/** How the reader appears on Perfil: a name and a small JPEG in base64, both optional. */
export type Profile = { name?: string; photo?: string }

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

  function setText(key: string, value: string) {
    const next = new Map(values)
    next.set(key, value)
    pendingRemovals.delete(key)
    commit(next)
    persist(() => port.set(key, value))
  }

  function clear(key: string) {
    if (!values.has(key)) return
    const next = new Map(values)
    next.delete(key)
    commit(next)
    pendingRemovals.add(key)
    persist(async () => {
      await port.remove(key)
      pendingRemovals.delete(key)
    })
  }

  const readerName = (): string | null => values.get(READER_NAME_KEY) ?? null
  const readerPhoto = (): string | null => values.get(READER_PHOTO_KEY) ?? null

  const daysRead = (): string[] =>
    [...values.keys()]
      .filter((key) => key.startsWith(DAY_READ_PREFIX))
      .map((key) => key.slice(DAY_READ_PREFIX.length))
      .sort()

  function habits(): Habits {
    const set: Habits = {}
    for (const habit of HABITS) {
      const goal = Number(values.get(HABIT_PREFIX + habit))
      if (isHabitGoal(habit, goal)) set[habit] = goal
    }
    return set
  }

  function setHabit(habit: Habit, goal: number | null) {
    if (goal === null) return clear(HABIT_PREFIX + habit)
    if (!isHabitGoal(habit, goal)) throw new RangeError(`Invalid goal ${goal}`)
    setText(HABIT_PREFIX + habit, String(goal))
  }

  /** A blank name forgets it. */
  function setReaderName(name: string) {
    const trimmed = name.trim()
    if (trimmed) setText(READER_NAME_KEY, trimmed)
    else clear(READER_NAME_KEY)
  }

  function setReaderPhoto(photo: string | null) {
    if (photo) setText(READER_PHOTO_KEY, photo)
    else clear(READER_PHOTO_KEY)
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
    setText,
    appearance(): Appearance {
      const value = values.get(APPEARANCE_KEY)
      return value === 'light' || value === 'dark' ? value : 'auto'
    },
    libraryView: (): LibraryView => (values.get(LIBRARY_VIEW_KEY) === 'list' ? 'list' : 'grid'),
    setLibraryView: (view: LibraryView) => setText(LIBRARY_VIEW_KEY, view),
    /** Every key that starts with `prefix`, without it. */
    keysWithPrefix: (prefix: string): string[] =>
      [...values.keys()].filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length)),
    /** Whether search results show other readers' ratings; on until turned off. */
    searchRatings: (): boolean => values.get(SEARCH_RATINGS_KEY) !== 'off',
    setSearchRatings: (show: boolean) => setText(SEARCH_RATINGS_KEY, show ? 'on' : 'off'),
    /** Whether the widget takes the colours of the cover; off until turned on. */
    widgetTint: (): boolean => values.get(WIDGET_TINT_KEY) === 'on',
    setWidgetTint: (on: boolean) => setText(WIDGET_TINT_KEY, on ? 'on' : 'off'),
    /** Whether a good day or a long streak is celebrated; on until turned off. */
    cheers: (): boolean => values.get(CHEERS_KEY) !== 'off',
    setCheers: (on: boolean) => setText(CHEERS_KEY, on ? 'on' : 'off'),
    /** The day of the last celebration ("2026-12-28"): there is one a day at most. */
    cheeredOn: (): string | null => values.get(CHEERED_KEY) ?? null,
    setCheeredOn: (day: string | null) => (day ? setText(CHEERED_KEY, day) : clear(CHEERED_KEY)),
    /** Every text stored under keys that start with `prefix`. */
    textsWithPrefix: (prefix: string): string[] =>
      [...values].filter(([key]) => key.startsWith(prefix)).map(([, value]) => value),
    readerName,
    setReaderName,
    readerPhoto,
    setReaderPhoto,
    profile(): Profile {
      const name = readerName()
      const photo = readerPhoto()
      return { ...(name !== null && { name }), ...(photo !== null && { photo }) }
    },
    /** Takes from a backup only what the reader has not set here. Returns whether anything changed. */
    restoreProfile({ name, photo }: Profile): boolean {
      const useName = Boolean(name?.trim()) && readerName() === null
      const usePhoto = Boolean(photo) && readerPhoto() === null
      if (useName && name) setReaderName(name)
      if (usePhoto && photo) setReaderPhoto(photo)
      return useName || usePhoto
    },
    /** The goals of every day that are set. */
    habits,
    setHabit,
    /** Takes from a backup only the ones not set here. Returns how many. */
    restoreHabits(goals: Habits): number {
      const known = habits()
      const added = HABITS.filter((habit) => known[habit] === undefined && goals[habit] !== undefined)
      for (const habit of added) setHabit(habit, goals[habit] ?? null)
      return added.length
    },
    /** The days marked as read, oldest first. */
    readDays: (): string[] => daysRead(),
    setDayRead(day: string, read: boolean) {
      if (read) setText(DAY_READ_PREFIX + day, day)
      else clear(DAY_READ_PREFIX + day)
    },
    /** Adds the days of a backup to the ones here. Returns how many were new. */
    restoreReadDays(days: readonly string[]): number {
      const known = new Set(daysRead())
      const added = days.filter((day) => !known.has(day))
      for (const day of added) setText(DAY_READ_PREFIX + day, day)
      return added.length
    },
    setAppearance: (appearance: Appearance) => setText(APPEARANCE_KEY, appearance),
    /** Removes a stored value of any kind. */
    clear,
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
