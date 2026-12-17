import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ratingAt, ratingCaption, ratingText, starFill } from './rating.ts'

describe('ratingAt', () => {
  it('gives the half star under the finger', () => {
    assert.equal(ratingAt(10, 250), 0.5)
    assert.equal(ratingAt(40, 250), 1)
    assert.equal(ratingAt(160, 250), 3.5)
    assert.equal(ratingAt(249, 250), 5)
  })
  it('is none past the start, and five past the end', () => {
    assert.equal(ratingAt(0, 250), null)
    assert.equal(ratingAt(-30, 250), null)
    assert.equal(ratingAt(900, 250), 5)
  })
})

describe('starFill', () => {
  it('fills whole stars, then half of the next one', () => {
    assert.deepEqual([1, 2, 3, 4, 5].map((star) => starFill(3.5, star)), [1, 1, 1, 0.5, 0])
    assert.deepEqual([1, 2, 3, 4, 5].map((star) => starFill(null, star)), [0, 0, 0, 0, 0])
  })
})

describe('rating text', () => {
  it('writes halves with a comma', () => {
    assert.equal(ratingText(4.5), '4,5 de 5')
    assert.equal(ratingText(4), '4 de 5')
  })
  it('names a half like the whole star below it', () => {
    assert.equal(ratingCaption(4.5), '4,5 · Me encantó')
    assert.equal(ratingCaption(5), '5 · Imprescindible')
    assert.equal(ratingCaption(0.5), '0,5 · No me gustó')
    assert.equal(ratingCaption(null), 'Toca o desliza para puntuar')
  })
})
