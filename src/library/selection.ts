export type Selection = ReturnType<typeof createSelection>

/** Books ticked to act on several at once, in the order they were ticked; null when not selecting. */
export function createSelection() {
  let ids: readonly string[] | null = null
  const listeners = new Set<() => void>()
  const set = (next: readonly string[] | null) => {
    ids = next
    for (const listener of listeners) listener()
  }
  return {
    get: () => ids,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start: (id?: string) => set(id === undefined ? [] : [id]),
    toggle: (id: string) => set(ids?.includes(id) ? ids.filter((other) => other !== id) : [...(ids ?? []), id]),
    add: (more: readonly string[]) => set([...new Set([...(ids ?? []), ...more])]),
    clear: () => set(null),
  }
}

/** The selection of Biblioteca, shared with the screens that put it somewhere. */
export const librarySelection = createSelection()
