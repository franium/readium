import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { knownAuthorsFirst } from './known-authors.ts'

const book = (title: string, ...authors: string[]) => ({ title, authors })
const titles = (books: { title: string; authors: string[] }[]) => books.map((b) => `${b.title}, ${b.authors[0] ?? ''}`)

describe('knownAuthorsFirst', () => {
  const library = [book('It', 'Stephen King'), book('Harry Potter', 'J.K. Rowling'), book('Sin autor')]
  const results = [book('Otros mundos', 'Ana Pérez'), book('Otros mundos', 'Luis Gil'), book('Otros mundos', 'Stephen King'), book('Anónimo de otros mundos')]

  it('puts the author the reader has first and leaves the rest in order', () => {
    assert.deepEqual(titles(knownAuthorsFirst(results, library, 'Otros mundos')), [
      'Otros mundos, Stephen King', 'Otros mundos, Ana Pérez', 'Otros mundos, Luis Gil', 'Anónimo de otros mundos, ',
    ])
    assert.deepEqual(knownAuthorsFirst(results, [], 'otros mundos'), results)
  })

  it('works while the last word is half typed, and with the author typed too', () => {
    assert.equal(knownAuthorsFirst(results, library, 'otros mun')[0]?.authors[0], 'Stephen King')
    assert.equal(knownAuthorsFirst(results, library, 'king otros mundos')[0]?.authors[0], 'Stephen King')
  })

  it('leaves a known author where it was when the book is not what was typed', () => {
    const dune = [book('Dune', 'Frank Herbert'), book('Mientras escribo', 'Stephen King')]
    assert.deepEqual(knownAuthorsFirst(dune, library, 'dune'), dune)
    assert.deepEqual(knownAuthorsFirst(results, library, 'isbn:9780441013593'), results)
  })

  it('knows a name written another way', () => {
    const found = [book('Harry', 'Otra'), book('Harry', 'Rowling, J. K.')]
    assert.equal(knownAuthorsFirst(found, library, 'harry')[0]?.authors[0], 'Rowling, J. K.')
  })
})
