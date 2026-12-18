import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { queryFromShare } from './shared-text.ts'

describe('queryFromShare', () => {
  it('finds an ISBN anywhere', () => {
    assert.equal(queryFromShare('Mira este: ISBN 978-84-450-0066-3'), 'isbn:9788445000663')
  })
  it('reads the ISBN-10 of an Amazon link, or its title when the code is not one', () => {
    assert.equal(queryFromShare('https://www.amazon.es/Se%C3%B1or-los-Anillos-Tolkien/dp/8445000667/ref=sr_1_1'), 'isbn:9788445000663')
    assert.equal(queryFromShare('https://www.amazon.es/El-nombre-del-viento/dp/B00ABCDEFG'), 'El nombre del viento')
  })
  it('reads the title of a Goodreads link', () => {
    assert.equal(queryFromShare('https://www.goodreads.com/book/show/186074.The_Name_of_the_Wind'), 'The Name of the Wind')
    assert.equal(queryFromShare('Check out https://www.goodreads.com/book/show/7235533-the-way-of-kings?ac=1'), 'the way of kings')
  })
  it('reads the title from other shops', () => {
    assert.equal(queryFromShare('https://www.casadellibro.com/libro-el-imperio-final/9788466658898/2179633'), 'isbn:9788466658898')
    assert.equal(queryFromShare('https://www.todostuslibros.com/libros/la-sombra-del-viento_978-84-08-17'), 'la sombra del viento')
  })
  it('keeps plain words without their links', () => {
    assert.equal(queryFromShare('Dune, de Frank Herbert https://example.com/'), 'Dune, de Frank Herbert')
    assert.equal(queryFromShare('  '), null)
  })
})
