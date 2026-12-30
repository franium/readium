import {
  canFinishInYear,
  finishedIn,
  markAsRead,
  moveToShelf,
  newBook,
  rateBook,
  recordSession,
  newQuotes,
  removeQuote,
  removeQuotes,
  removeSession,
  saveQuote,
  setCurrentPage,
  setFinishedAt,
  setFinishedYear,
  setFormat,
  setListened,
  setWanted,
  setMasterpiece,
  setNextUp,
  setNotes,
  setSessionMinutes,
  setStartedAt,
  withBookDefaults,
  withMissingDetails,
  type Book,
  type BookFormat,
  type BookInfo,
  type Quote,
  type Shelf,
} from './book.ts'
import { NO_CARDS, type BookCards } from './cards.ts'
import type { BookDetails } from './details.ts'
import { seriesId, withCatalogFacts, withOrder, withSeries, type CatalogFacts, type Series } from './series.ts'
import type { Topic } from './topics.ts'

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
export function createLibraryStore(
  port: LibraryPort,
  clock: () => number = Date.now,
  onPersistError: (error: unknown) => void = (error) => console.warn('[library] persist failed', error),
) {
  let books = new Map<string, Book>()
  let snapshot: Book[] = []
  const pendingRemovals = new Set<string>()
  const listeners = new Set<() => void>()
  let writes: Promise<void> = Promise.resolve()

  function commit(next: Map<string, Book>) {
    books = next
    snapshot = [...books.values()]
    for (const listener of listeners) listener()
  }

  function persist(task: () => Promise<void>) {
    writes = writes.then(task).catch(onPersistError)
  }

  function put(book: Book) {
    const next = new Map(books)
    next.set(book.id, book)
    pendingRemovals.delete(book.id)
    commit(next)
    persist(() => port.save(book))
  }

  /** Saves many books with one notification and one write. */
  function putMany(changed: readonly Book[]) {
    if (changed.length === 0) return
    const next = new Map(books)
    for (const book of changed) {
      next.set(book.id, book)
      pendingRemovals.delete(book.id)
    }
    commit(next)
    persist(() => port.saveMany([...changed]))
  }

  function update(id: string, change: (book: Book) => Book) {
    const current = books.get(id)
    if (!current) return
    const changed = change(current)
    if (changed !== current) put(changed)
  }

  /** Saves edits to several books at once. Returns them as they were, for undo. */
  function editMany(changed: readonly Book[]): Book[] {
    const now = clock()
    const before = changed.flatMap((book) => books.get(book.id) ?? [])
    putMany(changed.map((book) => ({ ...book, updatedAt: now })))
    return before
  }

  /** Returns the removed books as they were, for undo. */
  function removeMany(ids: readonly string[]): Book[] {
    const removed = ids.flatMap((id) => books.get(id) ?? [])
    if (removed.length === 0) return []
    const next = new Map(books)
    for (const { id } of removed) {
      next.delete(id)
      pendingRemovals.add(id)
    }
    commit(next)
    for (const { id } of removed) {
      persist(async () => {
        await port.remove(id)
        pendingRemovals.delete(id)
      })
    }
    return removed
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
    /** Adds volumes of a series to Por leer, all at once. Returns the ids of the new ones, for undo. */
    addVolumes(volumes: readonly { position: number; book: BookInfo }[], series: Pick<Series, 'name' | 'key'>): string[] {
      const now = clock()
      const added = new Map<string, Book>()
      for (const { position, book } of volumes) {
        if (books.has(book.id) || added.has(book.id)) continue
        added.set(book.id, { ...newBook(book, 'want', now), series: { name: series.name, position, ...(series.key && { key: series.key }) } })
      }
      putMany([...added.values()])
      return [...added.keys()]
    },
    /** Moves a book to another shelf. Returns the book as it was, for undo, or undefined if nothing changed. */
    move(id: string, shelf: Shelf): Book | undefined {
      const before = books.get(id)
      update(id, (book) => moveToShelf(book, shelf, clock()))
      return before && books.get(id) !== before ? before : undefined
    },
    rate(id: string, rating: number | null) {
      update(id, (book) => (book.rating === rating ? book : rateBook(book, rating, clock())))
    },
    /** Sets a book above its five stars, or takes it back. */
    setMasterpiece(id: string, masterpiece: boolean) {
      update(id, (book) => ((book.masterpiece ?? false) === masterpiece ? book : setMasterpiece(book, masterpiece, clock())))
    },
    setStartedAt(id: string, date: number) {
      update(id, (book) => setStartedAt(book, date, clock()))
    },
    setFinishedAt(id: string, date: number) {
      update(id, (book) => setFinishedAt(book, date, clock()))
    },
    /**
     * Records that these read books were finished in `year`, day unknown. Books that already have a
     * finish date are left alone. Returns the changed books as they were, for undo.
     */
    markReadInYear(ids: readonly string[], year: number): Book[] {
      const before = ids
        .map((id) => books.get(id))
        .filter((book): book is Book => book !== undefined && canFinishInYear(book, year))
      const now = clock()
      putMany(before.map((book) => setFinishedYear(book, year, now)))
      return before
    },
    /** Moves several books to Leídos, read in `year` or some day (null). Returns the changed ones as they were, for undo. */
    markRead(ids: readonly string[], year: number | null): Book[] {
      const now = clock()
      const changes = ids.flatMap((id) => {
        const before = books.get(id)
        const after = before && markAsRead(before, year, now)
        return before && after && after !== before ? [{ before, after }] : []
      })
      putMany(changes.map(({ after }) => after))
      return changes.map(({ before }) => before)
    },
    /** Puts a book in Leídos, finished in `year` or some day (null), over the date it had. Returns it as it was, for undo. */
    finishIn(id: string, year: number | null): Book | undefined {
      const before = books.get(id)
      update(id, (book) => finishedIn(book, year, clock()))
      return before
    },
    /** Chooses a waiting book as the next one to read; false takes it back. */
    setNextUp(id: string, chosen: boolean) {
      update(id, (book) => (chosen === (book.nextUp !== undefined) ? book : setNextUp(book, chosen, clock())))
    },
    setFormat(id: string, format: BookFormat | null) {
      update(id, (book) => ((book.format ?? null) === format ? book : setFormat(book, format, clock())))
    },
    /** Puts the book on the wish list, or takes it off. */
    setWanted(id: string, wanted: boolean) {
      update(id, (book) => ((book.wanted ?? false) === wanted ? book : setWanted(book, wanted, clock())))
    },
    /** Minutes listened to an audiobook out of its length. */
    setListened(id: string, listened: number, duration: number) {
      update(id, (book) =>
        book.listened === listened && book.duration === duration ? book : setListened(book, listened, duration, clock()),
      )
    },
    setCurrentPage(id: string, page: number) {
      update(id, (book) => (book.currentPage === page ? book : setCurrentPage(book, page, clock())))
    },
    /** Records a timed sitting and the page it reached. */
    recordSession(id: string, session: { at: number; from: number | null }, page: number, minutes: number) {
      update(id, (book) => recordSession(book, session, page, minutes, clock()))
    },
    setSessionMinutes(id: string, at: number, minutes: number) {
      update(id, (book) => setSessionMinutes(book, at, minutes, clock()))
    },
    /** Forgets a timed sitting. Returns the book as it was, for undo. */
    removeSession(id: string, at: number): Book | undefined {
      const before = books.get(id)
      update(id, (book) => removeSession(book, at, clock()))
      return before
    },
    setNotes(id: string, notes: string) {
      update(id, (book) => ((book.notes ?? '') === notes.trim() ? book : setNotes(book, notes, clock())))
    },
    /** Corrects by hand what the catalogue says. */
    editDetails(id: string, details: BookDetails) {
      update(id, (book) => ({ ...book, ...details, updatedAt: clock() }))
    },
    /** Adds a quote, or changes the one with its id. `place` puts a removed one back where it was. */
    saveQuote(id: string, quote: Quote, place?: number) {
      update(id, (book) => saveQuote(book, quote, clock(), place))
    },
    removeQuote(id: string, quoteId: string) {
      update(id, (book) => removeQuote(book, quoteId, clock()))
    },
    /** Adds the passages the book does not have yet. Returns the quotes added, for undo. */
    addQuotes(id: string, passages: readonly string[]): Quote[] {
      const book = books.get(id)
      if (!book) return []
      const added = newQuotes(book, passages, clock())
      if (added.length > 0) update(id, (current) => added.reduce((all, quote) => saveQuote(all, quote, clock()), current))
      return added
    },
    removeQuotes(id: string, quoteIds: readonly string[]) {
      update(id, (book) => removeQuotes(book, quoteIds, clock()))
    },
    /** Changes the cards of a book. Returns the ones it had, for undo. */
    editCards(id: string, change: (cards: BookCards) => BookCards): BookCards {
      const before = books.get(id)?.cards ?? NO_CARDS
      update(id, (book) => ({ ...book, cards: change(before), updatedAt: clock() }))
      return before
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
    /** Puts a sharper picture of the same cover; not a user edit. */
    upgradeCover(id: string, coverUrl: string) {
      update(id, (book) => (book.coverUrl === coverUrl ? book : { ...book, coverUrl }))
    },
    /** Records what a catalogue says about a book, only where nothing is known yet; not a user edit. */
    classify(id: string, facts: CatalogFacts) {
      update(id, (book) => withCatalogFacts(book, facts, snapshot))
    },
    /** Sets the series by hand; null says the book has none. */
    setSeries(id: string, series: Series | null) {
      update(id, (book) => ({ ...book, series, updatedAt: clock() }))
    },
    /** Moves books to their place in a series counted another way, unless their number changed meanwhile; not a user edit. */
    renumber(moves: readonly { id: string; from: number | null; to: number | null }[]) {
      putMany(
        moves.flatMap(({ id, from, to }) => {
          const book = books.get(id)
          return book?.series && from !== to && book.series.position === from ? [{ ...book, series: { ...book.series, position: to } }] : []
        }),
      )
    },
    /** Renames a series in every book that belongs to it. */
    renameSeries(group: string, name: string) {
      const now = clock()
      putMany(
        snapshot.flatMap((book) =>
          book.series && seriesId(book.series.name) === group
            ? [{ ...book, series: { ...book.series, name: name.trim() }, updatedAt: now }]
            : [],
        ),
      )
    },
    /** Takes every book out of a series, for good: it is not looked up again. Returns them as they were, for undo. */
    removeSeries: (group: string): Book[] =>
      editMany(snapshot.flatMap((book) => (book.series && seriesId(book.series.name) === group ? [{ ...book, series: null }] : []))),
    /** Changes the name a catalogue gave a series, wherever it is still that one; not a user edit. */
    translateSeries(key: string, from: string, to: string) {
      putMany(
        snapshot.flatMap((book) =>
          book.series?.key === key && seriesId(book.series.name) === seriesId(from) ? [{ ...book, series: { ...book.series, name: to } }] : [],
        ),
      )
    },
    /** Sets the topics by hand; empty says the book has none. */
    setTopics(id: string, topics: Topic[]) {
      update(id, (book) => ({ ...book, topics, updatedAt: clock() }))
    },
    /** Puts several books in a series. Returns the changed ones as they were, for undo. */
    assignSeries: (ids: readonly string[], name: string, { numbered }: { numbered: boolean }): Book[] =>
      editMany(withSeries(snapshot, ids, name, numbered)),
    /** Numbers the books of a series in the order given. Returns the changed ones as they were, for undo. */
    reorderSeries: (ids: readonly string[]): Book[] => editMany(withOrder(snapshot, ids)),
    /** Adds and removes topics of several books. Returns the changed ones as they were, for undo. */
    assignTopics: (ids: readonly string[], { add, remove }: { add: readonly Topic[]; remove: readonly Topic[] }): Book[] =>
      editMany(
        ids.flatMap((id) => {
          const book = books.get(id)
          if (!book) return []
          const current = book.topics ?? []
          const kept = current.filter((topic) => !remove.includes(topic))
          const missing = add.filter((topic) => !kept.includes(topic))
          return missing.length === 0 && kept.length === current.length ? [] : [{ ...book, topics: [...kept, ...missing] }]
        }),
      ),
    remove: (id: string): Book | undefined => removeMany([id])[0],
    removeMany,
    /**
     * Merges books from an import or a backup: adds new ones, replaces a book only when the
     * incoming copy was updated more recently, and never removes anything. In a `complete` copy, a
     * book without format has none; otherwise the copy may just not know of it.
     */
    merge(incoming: readonly Book[], { complete = false }: { complete?: boolean } = {}): { added: number; updated: number; unchanged: number } {
      const next = new Map(books)
      const changed: Book[] = []
      let added = 0
      let updated = 0
      for (const book of incoming) {
        const current = next.get(book.id)
        if (!current) added += 1
        else if (book.updatedAt > current.updatedAt) updated += 1
        else continue
        // Imports and older backups know nothing of series, topics, daily pages, sittings, quotes, cards or format: keep the ones here.
        const { series = current?.series, topics = current?.topics, pageLog = current?.pageLog, quotes = current?.quotes, cards = current?.cards, sessions = current?.sessions } = book
        const { format = complete ? undefined : current?.format } = book
        const merged = { ...book, ...(series !== undefined && { series }), ...(topics && { topics }), ...(pageLog && { pageLog }), ...(quotes && { quotes }), ...(cards && { cards }), ...(sessions && { sessions }), ...(format && { format }) }
        next.set(book.id, merged)
        pendingRemovals.delete(book.id)
        changed.push(merged)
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
    /** Puts several books back exactly as they were (undo of a bulk change). */
    restoreMany(previous: readonly Book[]) {
      putMany(previous)
    },
    /**
     * Writes the whole in-memory library again (after a failed write). Rejects if it fails again,
     * so the caller can keep warning the user.
     */
    async resaveAll() {
      await writes
      const removals = [...pendingRemovals]
      const all = snapshot
      await port.saveMany(all)
      for (const id of removals) {
        await port.remove(id)
        pendingRemovals.delete(id)
      }
    },
    /** Resolves once every queued write has been persisted. */
    flush: () => writes,
  }
}
