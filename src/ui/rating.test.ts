import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ratingAt, ratingCaption, ratingFigure, ratingLabel, ratingText, starFill } from './rating.ts'

describe('ratingAt', () => {
  it('gives the quarter of a star under the finger', () => {
    assert.deepEqual([10, 20, 30, 45].map((x) => ratingAt(x, 250)), [0.25, 0.5, 0.75, 1])
    assert.equal(ratingAt(160, 250), 3.25)
    assert.equal(ratingAt(249, 250), 5)
  })
  it('is none past the start, and five past the end', () => {
    assert.equal(ratingAt(0, 250), null)
    assert.equal(ratingAt(-30, 250), null)
    assert.equal(ratingAt(900, 250), 5)
  })
})

describe('starFill', () => {
  it('fills whole stars, then a part of the next one', () => {
    assert.deepEqual([1, 2, 3, 4, 5].map((star) => starFill(3.25, star)), [1, 1, 1, 0.25, 0])
    assert.deepEqual([1, 2, 3, 4, 5].map((star) => starFill(null, star)), [0, 0, 0, 0, 0])
  })
})

describe('rating text', () => {
  it('writes parts with a comma', () => {
    assert.equal(ratingText(4.5), '4,5 de 5')
    assert.equal(ratingText(4.25), '4,25 de 5')
    assert.deepEqual([5, 4.5, 4.25].map(ratingFigure), ['5,0', '4,5', '4,25'])
    assert.equal(ratingText(4), '4 de 5')
  })
  it('has words for each half, that never praise a low one', () => {
    assert.deepEqual([1, 1.75, 2, 2.5, 3, 3.75, 4].map(ratingLabel), ['No me gustó', 'No me gustó', 'Esperaba más', 'Se deja leer', 'Estuvo bien', 'Me gustó', 'Me gustó mucho'])
    assert.equal(ratingCaption(4.5), '4,5 · Me encantó')
    assert.equal(ratingCaption(5), '5 · Imprescindible')
    assert.equal(ratingCaption(0.5), '0,5 · No pude con él')
    assert.equal(ratingCaption(null), 'Toca o desliza para puntuar')
  })
})
