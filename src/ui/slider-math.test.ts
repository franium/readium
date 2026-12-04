import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { valueAtPosition, wavePath } from './slider-math.ts'

describe('valueAtPosition', () => {
  it('maps a touch along the track to a whole value', () => {
    assert.equal(valueAtPosition(50, 200, 236), 59)
    assert.equal(valueAtPosition(200, 200, 236), 236)
    assert.equal(valueAtPosition(0, 200, 236), 0)
  })

  it('clamps touches outside the track', () => {
    assert.equal(valueAtPosition(-30, 200, 236), 0)
    assert.equal(valueAtPosition(260, 200, 236), 236)
  })

  it('returns 0 before the track has been measured', () => {
    assert.equal(valueAtPosition(50, 0, 236), 0)
  })
})

describe('wavePath', () => {
  it('draws a sine-like wave of half-wave curves along the given length', () => {
    const d = wavePath(40, 20, 3, 7)
    assert.ok(d.startsWith('M0 7'))
    assert.equal(d.match(/Q/g)?.length, 4)
    assert.ok(d.includes('Q5 4 10 7'))
    assert.ok(d.includes('Q15 10 20 7'))
  })

  it('covers a partial last half-wave', () => {
    assert.equal(wavePath(25, 20, 3, 7).match(/Q/g)?.length, 3)
  })
})
