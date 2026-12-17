import type { SettingsStore } from './settings-store.ts'

/** A list of books the reader puts together. It points at books, so one book can be in several. */
export type Collection = {
  id: string
  name: string
  /**
   * In the order they were added. Books removed from the library stay listed here, so undoing the
   * removal puts them back; screens show only the books that exist.
   */
  bookIds: string[]
  createdAt: number
  updatedAt: number
}

export const COLLECTION_NAME_MAX = 40

const PREFIX = 'collection:'
const byName = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
const sameName = (a: string, b: string) => byName.compare(a.trim(), b.trim()) === 0

export function isCollection(value: unknown): value is Collection {
  if (typeof value !== 'object' || value === null) return false
  const c = value as Record<string, unknown>
  return (
    typeof c.id === 'string' &&
    c.id !== '' &&
    typeof c.name === 'string' &&
    c.name.trim() !== '' &&
    Array.isArray(c.bookIds) &&
    c.bookIds.every((id) => typeof id === 'string') &&
    Number.isFinite(c.createdAt) &&
    Number.isFinite(c.updatedAt)
  )
}

function parse(text: string): Collection | null {
  try {
    const value: unknown = JSON.parse(text)
    return isCollection(value) ? value : null
  } catch {
    return null
  }
}

export type Collections = ReturnType<typeof createCollections>

/** The reader's collections, one record each in the settings store, which queues the writes. */
export function createCollections(settings: SettingsStore, clock: () => number = Date.now) {
  let cache: { version: number; list: readonly Collection[] } | null = null

  function all(): readonly Collection[] {
    const version = settings.getVersion()
    if (cache?.version !== version) {
      const list = settings
        .textsWithPrefix(PREFIX)
        .map(parse)
        .filter((c): c is Collection => c !== null)
        .sort((a, b) => byName.compare(a.name, b.name))
      cache = { version, list }
    }
    return cache.list
  }

  const get = (id: string) => all().find((c) => c.id === id)
  const put = (collection: Collection) => settings.setText(PREFIX + collection.id, JSON.stringify(collection))

  /** Why a name cannot be used, or null. Pass the collection's id when renaming it. */
  function nameProblem(name: string, id?: string): string | null {
    const trimmed = name.trim()
    if (trimmed === '') return 'Escribe un nombre.'
    if (trimmed.length > COLLECTION_NAME_MAX) return `Usa ${COLLECTION_NAME_MAX} letras como mucho.`
    return all().some((c) => c.id !== id && sameName(c.name, trimmed)) ? 'Ya tienes una colección con ese nombre.' : null
  }

  function assertName(name: string, id?: string) {
    const problem = nameProblem(name, id)
    if (problem) throw new RangeError(problem)
  }

  return {
    /** By name. The same array until a setting changes. */
    all,
    get,
    nameProblem,
    create(name: string, bookIds: readonly string[] = []): Collection {
      assertName(name)
      const now = clock()
      const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      const collection = { id, name: name.trim(), bookIds: [...new Set(bookIds)], createdAt: now, updatedAt: now }
      put(collection)
      return collection
    },
    rename(id: string, name: string) {
      const current = get(id)
      if (!current) return
      assertName(name, id)
      put({ ...current, name: name.trim(), updatedAt: clock() })
    },
    changeBooks(id: string, { add = [], remove = [] }: { add?: readonly string[]; remove?: readonly string[] }) {
      const current = get(id)
      if (!current || add.length + remove.length === 0) return
      const kept = current.bookIds.filter((bookId) => !remove.includes(bookId))
      put({ ...current, bookIds: [...new Set([...kept, ...add])], updatedAt: clock() })
    },
    /** Forgets the collection; its books stay in the library. */
    remove: (id: string) => settings.clear(PREFIX + id),
    /** Puts a removed collection back exactly as it was (undo). */
    restore: put,
    /**
     * Merges a backup and returns how many collections changed. Newer copies win and nothing is
     * deleted; one made separately with the same name is joined instead of duplicated.
     */
    merge(incoming: readonly Collection[]): number {
      let changed = 0
      for (const collection of incoming) {
        const current = get(collection.id)
        const twin = all().find((c) => c.id !== collection.id && sameName(c.name, collection.name))
        if (current) {
          if (collection.updatedAt <= current.updatedAt) continue
          // Another collection took that name here: keep both apart under the current one.
          put(twin ? { ...collection, name: current.name } : collection)
        } else if (twin) {
          const missing = collection.bookIds.filter((id) => !twin.bookIds.includes(id))
          if (missing.length === 0) continue
          put({ ...twin, bookIds: [...twin.bookIds, ...missing], updatedAt: clock() })
        } else {
          put(collection)
        }
        changed += 1
      }
      return changed
    },
  }
}
