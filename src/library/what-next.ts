import { firstToRead, type Book, type BookFormat } from './book.ts'
import type { Topic } from './topics.ts'

export type Length = 'short' | 'medium' | 'long'
export const LENGTHS: readonly Length[] = ['short', 'medium', 'long']
export const LENGTH_LABEL: Record<Length, string> = { short: 'Corto', medium: 'Medio', long: 'Largo' }

const SHORT_BELOW = 250
const LONG_FROM = 450

/** What the reader is in the mood for; null does not mind. */
export type Mood = { topic: Topic | null; length: Length | null; format: BookFormat | null }
export const ANY_MOOD: Mood = { topic: null, length: null, format: null }

function lengthOf({ pageCount }: Book): Length | null {
  if (!pageCount) return null
  return pageCount < SHORT_BELOW ? 'short' : pageCount < LONG_FROM ? 'medium' : 'long'
}

/**
 * The books of Por leer that could be started today: at home, so neither wished for nor lent, and
 * without skipping an earlier volume of their series that also waits or is being read.
 */
export const readyToRead = (books: readonly Book[]): Book[] =>
  books.filter((b) => b.shelf === 'want' && !b.wanted && !b.lentTo && firstToRead(b, books) === b)

export const fitsMood = (book: Book, { topic, length, format }: Mood): boolean =>
  (topic === null || (book.topics?.includes(topic) ?? false)) &&
  (length === null || lengthOf(book) === length) &&
  (format === null || book.format === format)

/** A number that depends on the book and the seed alone, so the order holds while the page is open. */
function drawOf(id: string, seed: number): number {
  let hash = seed | 0
  for (let i = 0; i < id.length; i += 1) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193)
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b)
  return (hash ^ (hash >>> 13)) >>> 0
}

/** The books in an order drawn by lot: going through it shows each one once before any repeats. */
export const inDrawnOrder = (books: readonly Book[], seed: number): Book[] =>
  [...books].sort((a, b) => drawOf(a.id, seed) - drawOf(b.id, seed) || (a.id < b.id ? -1 : 1))
