import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isbnFromBarcode } from './isbn.ts'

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
