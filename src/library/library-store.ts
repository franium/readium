import {
  moveToShelf,
  newBook,
  rateBook,
  setCurrentPage,
  setFinishedAt,
  setNotes,
  setStartedAt,
  withBookDefaults,
  withMissingDetails,
  type Book,
  type BookInfo,
  type Shelf,
} from './book.ts'

/** Persistence port: the store never waits on it to update the UI. */
export type LibraryPort = {
  loadAll: () => Promise<Book[]>
  save: (book: Book) => Promise<void>
  /** Saves many books in one transaction. */
  saveMany: (books: Book[]) => Promise<void>
  remove: (id: string) => Promise<void>
}

export type LibraryStore = ReturnType<typeof createLibraryStore>

/**
 * Local-first library: every action updates memory and notifies subscribers synchronously,
 * then persists in the background through a serialized write queue.
 */
export function createLibraryStore(port: LibraryPort, clock: () => number = Date.now) {
  let books = new Map<string, Book>()
  let snapshot: Book[] = []
  const listeners = new Set<() => void>()
  let writes: Promise<void> = Promise.resolve()

  function commit(next: Map<string, Book>) {
    books = next
    snapshot = [...books.values()]
    for (const listener of listeners) listener()
  }

  function persist(task: () => Promise<void>) {
    writes = writes.then(task).catch((error: unknown) => {
      console.warn('[library] persist failed', error)
    })
  }

  function put(book: Book) {
    const next = new Map(books)
    next.set(book.id, book)
    commit(next)
    persist(() => port.save(book))
  }

  function update(id: string, change: (book: Book) => Book) {
    const current = books.get(id)
    if (!current) return
    const changed = change(current)
    if (changed !== current) put(changed)
  }

  return {
    async load() {
      const loaded = await port.loadAll()
      commit(new Map(loaded.map((b) => [b.id, withBookDefaults(b)])))
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => snapshot,
    get: (id: string) => books.get(id),
    add(info: BookInfo, shelf: Shelf) {
      if (books.has(info.id)) return
      put(newBook(info, shelf, clock()))
    },
    move(id: string, shelf: Shelf) {
      update(id, (book) => moveToShelf(book, shelf, clock()))
    },
    rate(id: string, rating: number | null) {
      update(id, (book) => (book.rating === rating ? book : rateBook(book, rating, clock())))
    },
    setStartedAt(id: string, date: number) {
      update(id, (book) => setStartedAt(book, date, clock()))
    },
    setFinishedAt(id: string, date: number) {
      update(id, (book) => setFinishedAt(book, date, clock()))
    },
    setCurrentPage(id: string, page: number) {
      update(id, (book) => (book.currentPage === page ? book : setCurrentPage(book, page, clock())))
    },
    setNotes(id: string, notes: string) {
      update(id, (book) => ((book.notes ?? '') === notes.trim() ? book : setNotes(book, notes, clock())))
    },
    /** Fills empty catalogue fields (cover, synopsis...) from a search result; not a user edit. */
    fillDetails(id: string, info: BookInfo): boolean {
      const current = books.get(id)
      if (!current) return false
      const next = withMissingDetails(current, info)
      if (next === current) return false
      put(next)
      return true
    },
    remove(id: string): Book | undefined {
      const current = books.get(id)
      if (!current) return undefined
      const next = new Map(books)
      next.delete(id)
      commit(next)
      persist(() => port.remove(id))
      return current
    },
    /**
     * Merges books from an import or a backup: adds new ones, replaces a book only when the
     * incoming copy was updated more recently, and never removes anything.
     */
    merge(incoming: readonly Book[]): { added: number; updated: number; unchanged: number } {
      const next = new Map(books)
      const changed: Book[] = []
      let added = 0
      let updated = 0
      for (const book of incoming) {
        const current = next.get(book.id)
        if (!current) added += 1
        else if (book.updatedAt > current.updatedAt) updated += 1
        else continue
        next.set(book.id, book)
        changed.push(book)
      }
      if (changed.length > 0) {
        commit(next)
        persist(() => port.saveMany(changed))
      }
      return { added, updated, unchanged: incoming.length - added - updated }
    },
    /** Puts a removed book back exactly as it was (undo). */
    restore(book: Book) {
      put(book)
    },
    /** Resolves once every queued write has been persisted. */
    flush: () => writes,
  }
}
