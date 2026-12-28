import { normalizeKey, QUOTE_MAX_LENGTH, type Book } from '../library/book.ts'
import { pdfPages, type PdfLine } from './pdf-text.ts'

export type KindleNotes = { title: string; quotes: string[] }

/** What the reader wrote, not the book. */
const OWN_NOTE = /\|\s*(nota|note|notiz|notitie)\b/i

/** The end of a line keeps its space, unless a word was cut there on purpose: “—” and the word it opens go together. */
const join = (text: string, next: string) => (text === '' || /[\s—–-]$/.test(text) ? text + next : `${text} ${next}`)

const clean = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim()

/** Whether the notebook seems to be of the book. Kindle's titles bring the subtitle, and often a line of praise. */
export function isNotebookOf({ title }: KindleNotes, book: Pick<Book, 'title'>): boolean {
  const main = (text: string) => normalizeKey(text.split(/[:(]/)[0] ?? '')
  const [theirs, ours] = [normalizeKey(title), normalizeKey(book.title)]
  return theirs === '' || ` ${theirs} `.includes(` ${main(book.title)} `) || ` ${ours} `.includes(` ${main(title)} `)
}

/**
 * The passages highlighted in a book, from the PDF that Kindle makes of its notebook. In it each one goes
 * under a bold line, “Página 78 | Resaltar (Amarillo)”, further in than it, and before its date.
 * None when it has no highlights; a `PdfError` when it is no PDF.
 */
export function kindleNotes(bytes: Uint8Array): KindleNotes {
  // The number of the page is a bold line too, and may fall in the middle of a passage.
  const lines = pdfPages(bytes).flat().filter(({ text, bold }) => text.trim() !== '' && !(bold && /^\s*\d+\s*$/.test(text)))
  const quotes: string[] = []
  /** Where the heading of the passage under way starts, and what there is of it. */
  let heading: PdfLine | null = null
  let passage = ''
  const close = () => {
    const text = clean(passage)
    if (heading && text !== '' && !OWN_NOTE.test(heading.text)) quotes.push(text.length > QUOTE_MAX_LENGTH ? `${text.slice(0, QUOTE_MAX_LENGTH - 1).trimEnd()}…` : text)
    heading = null
    passage = ''
  }
  for (const line of lines) {
    if (line.bold) {
      close()
      if (line.text.includes('|')) heading = line
    } else if (heading !== null) {
      if (line.x > (heading as PdfLine).x + 1) passage = join(passage, line.text)
      else close()
    }
  }
  close()
  const end = lines.findIndex(({ bold }) => !bold)
  return { title: clean(lines.slice(0, Math.max(0, end)).reduce((text, line) => join(text, line.text), '')), quotes }
}
