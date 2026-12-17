import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { newBook } from './book.ts'
import { formOf, readDetails } from './details.ts'

const form = { title: ' Dune ', authors: 'Frank Herbert,  Brian Herbert, ', pages: '700', year: '1965', isbn: '0-441-01359-7' }

describe('readDetails', () => {
  it('reads what was typed', () => {
    assert.deepEqual(readDetails(form, 'cover', 100), {
      details: { title: 'Dune', authors: ['Frank Herbert', 'Brian Herbert'], coverUrl: 'cover', publishedYear: 1965, pageCount: 700, isbn: '9780441013593' },
      errors: null,
    })
  })
  it('only needs a title', () => {
    const { details } = readDetails({ title: 'Dune', authors: '', pages: '', year: '', isbn: '' }, null, null)
    assert.deepEqual(details, { title: 'Dune', authors: [], coverUrl: null, publishedYear: null, pageCount: null, isbn: null })
  })
  it('says what is wrong, field by field', () => {
    const { errors } = readDetails({ title: ' ', authors: '', pages: '0', year: 'x', isbn: '123' }, null, null)
    assert.deepEqual(Object.keys(errors ?? {}), ['title', 'pages', 'year', 'isbn'])
    assert.match(readDetails({ ...form, pages: '90' }, null, 100).errors?.pages ?? '', /página 100/)
  })
  it('gives back a book untouched', () => {
    const details = { title: 'Dune', authors: ['A', 'B'], coverUrl: null, publishedYear: 1965, pageCount: 700, isbn: '9780441013593' }
    const book = newBook({ id: 'x', description: null, ...details }, 'want', 1)
    assert.deepEqual(readDetails(formOf(book), null, null).details, details)
  })
})
