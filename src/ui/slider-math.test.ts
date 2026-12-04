import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { valueAtPosition } from './slider-math.ts'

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
