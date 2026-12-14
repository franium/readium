import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isbn10From13, isbnFromBarcode, toIsbn13 } from './isbn.ts'

describe('isbnFromBarcode', () => {
  it('accepts EAN-13 book barcodes (978 and 979) with a valid check digit', () => {
    assert.equal(isbnFromBarcode('9780441013593'), '9780441013593')
    assert.equal(isbnFromBarcode('979-10-90636-07-1'), '9791090636071')
  })

  it('rejects a wrong check digit, non-book EAN-13 and other lengths', () => {
    assert.equal(isbnFromBarcode('9780441013594'), null)
    assert.equal(isbnFromBarcode('8410000000006'), null)
    assert.equal(isbnFromBarcode('51234'), null)
    assert.equal(isbnFromBarcode('https://example.com'), null)
  })
})

describe('toIsbn13', () => {
  it('converts a valid ISBN-10, X check digit included', () => {
    assert.equal(toIsbn13('0-441-01359-7'), '9780441013593')
    assert.equal(toIsbn13('080442957X'), '9780804429573')
  })
  it('keeps a valid ISBN-13 and rejects invalid ones', () => {
    assert.equal(toIsbn13('978-0441013593'), '9780441013593')
    assert.equal(toIsbn13('0441013598'), null)
    assert.equal(toIsbn13('9780441013594'), null)
    assert.equal(toIsbn13(null), null)
  })
})

describe('isbn10From13', () => {
  it('gives the ISBN-10 of a 978 ISBN-13, and null when there is none', () => {
    assert.equal(isbn10From13('9780441013593'), '0441013597')
    assert.equal(isbn10From13('9780306406157'), '0306406152')
    assert.equal(isbn10From13('9780000000002'), '0000000000')
    assert.equal(isbn10From13('9798886451740'), null)
    assert.equal(isbn10From13('123'), null)
  })

  it('uses X for a check value of 10', () => {
    assert.equal(isbn10From13('9780804429573'), '080442957X')
  })
})
