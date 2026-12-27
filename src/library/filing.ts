import { FORMAT_LABEL, type Book } from './book.ts'
import { TOPIC_LABEL } from './topics.ts'

const oneOrCount = (names: readonly string[], many: string) => (names.length > 1 ? `${names.length}\u00a0${many}` : names[0])

/** How a book is filed, in one line: series, topics, collections and copy. Null when nothing is. */
export function filingSummary(book: Pick<Book, 'series' | 'topics' | 'format' | 'lentTo'>, collections: readonly string[]): string | null {
  const parts = [
    book.series?.name,
    oneOrCount((book.topics ?? []).map((topic) => TOPIC_LABEL[topic]), 'temas'),
    oneOrCount(collections, 'colecciones'),
    book.format && FORMAT_LABEL[book.format],
    book.lentTo && `Prestado a ${book.lentTo.name}`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}
