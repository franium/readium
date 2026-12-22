import type { Book } from '../library/book.ts'
import type { LibraryStore } from '../library/library-store.ts'
import { CATALOG_VERSION, type CatalogFacts } from '../library/series.ts'

/** Books the current lookup has not asked about, unless the reader already set both fields and the series has its id. */
export const needsFacts = (book: Book): boolean =>
  (book.catalogVersion ?? 0) < CATALOG_VERSION && (book.series === undefined || book.topics === undefined || (book.series !== null && !book.series.key))

type Options = {
  fetchFacts: (book: Book) => Promise<CatalogFacts>
  /** Pause between books: Open Library asks for about one request per second. */
  delayMs?: number
  /** Checked before each book, to stop when the app leaves the screen. */
  active?: () => boolean
}

/**
 * Asks for the series and topics of every book still unknown, one at a time, including those added
 * meanwhile. Stops at the first failure (offline, or the service is busy): the rest wait for the next run.
 */
export async function classifyLibrary(
  library: Pick<LibraryStore, 'getSnapshot' | 'classify'>,
  { fetchFacts, delayMs = 1500, active = () => true }: Options,
): Promise<void> {
  // Answered in part: they still need facts, but not in this run.
  const partial = new Set<string>()
  for (;;) {
    const book = library.getSnapshot().find((b) => needsFacts(b) && !partial.has(b.id))
    if (!book || !active()) return
    let facts: CatalogFacts
    try {
      facts = await fetchFacts(book)
    } catch {
      return
    }
    if (facts.partial) partial.add(book.id)
    library.classify(book.id, facts)
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
}
