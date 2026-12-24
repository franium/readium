import { authorsLine, normalizeKey, type Book, type Quote } from './book.ts'

export type BookQuote = { key: string; quote: Quote; book: Book }

/** When a quote was added, which its id tells. */
const addedAt = ({ id }: Quote) => Number(id.slice(1)) || 0

/** Every quote of the library, the latest first; with a query, those that have it in the text, the title or the author. */
export function libraryQuotes(books: readonly Book[], query = ''): BookQuote[] {
  const wanted = normalizeKey(query)
  return books
    .flatMap((book) => (book.quotes ?? []).map((quote) => ({ key: `${book.id}:${quote.id}`, quote, book })))
    .filter(({ quote, book }) => normalizeKey([quote.text, book.title, ...book.authors].join(' ')).includes(wanted))
    .sort((a, b) => addedAt(b.quote) - addedAt(a.quote))
}

/** A quote to send as text, with where it comes from: `“…”\n\nFrank Herbert, Dune (pág. 12)`. */
export function quoteText({ text, page }: Quote, { title, authors }: Pick<Book, 'title' | 'authors'>): string {
  const passage = /^[“”"«‘']/.test(text) ? text : `“${text}”`
  const source = authors.length === 0 ? title : `${authorsLine(authors)}, ${title}`
  return `${passage}\n\n${source}${page === null ? '' : ` (pág. ${page})`}`
}
