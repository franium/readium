import { toIsbn13 } from '../search/isbn.ts'
import type { Book, BookInfo } from './book.ts'

/** What a catalogue says about a book and the reader can correct. */
export type BookDetails = Pick<BookInfo, 'title' | 'authors' | 'coverUrl' | 'publishedYear' | 'pageCount'> & { isbn: string | null }

/** The same, as typed. */
export type DetailsForm = { title: string; authors: string; pages: string; year: string; isbn: string }

export type DetailsErrors = Partial<Record<keyof DetailsForm, string>>

export const TITLE_MAX = 300

export const formOf = (book: Book | undefined, typed: { title?: string; isbn?: string } = {}): DetailsForm => ({
  title: book?.title ?? typed.title ?? '',
  authors: book?.authors.join(', ') ?? '',
  pages: book?.pageCount ? String(book.pageCount) : '',
  year: book?.publishedYear ? String(book.publishedYear) : '',
  isbn: book?.isbn ?? typed.isbn ?? '',
})

/** Reads the form; only the title is needed. `currentPage` is the one the reader is on, if any. */
export function readDetails(
  form: DetailsForm,
  coverUrl: string | null,
  currentPage: number | null,
): { details: BookDetails; errors: null } | { details: null; errors: DetailsErrors } {
  const title = form.title.trim()
  const pages = form.pages.trim()
  const year = form.year.trim()
  const isbn = form.isbn.trim() === '' ? null : toIsbn13(form.isbn)
  const errors: DetailsErrors = {
    ...(title === '' && { title: 'Escribe el título.' }),
    ...(pages !== '' && !/^[1-9]\d{0,5}$/.test(pages)
      ? { pages: 'Escribe un número de páginas.' }
      : pages !== '' && Number(pages) < (currentPage ?? 0) && { pages: `Vas por la página ${currentPage}: no puede tener menos.` }),
    ...(year !== '' && !/^[1-9]\d{0,3}$/.test(year) && { year: 'Escribe un año, como 1984.' }),
    ...(form.isbn.trim() !== '' && isbn === null && { isbn: 'Ese ISBN no es válido. Revisa los números.' }),
  }
  if (Object.keys(errors).length > 0) return { details: null, errors }
  return {
    details: {
      title,
      authors: form.authors.split(',').map((name) => name.trim()).filter(Boolean),
      coverUrl,
      publishedYear: year === '' ? null : Number(year),
      pageCount: pages === '' ? null : Number(pages),
      isbn,
    },
    errors: null,
  }
}
