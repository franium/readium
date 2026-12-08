import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createStorageHealth } from './storage-health.ts'

describe('storage health', () => {
  it('goes from ok to write-failed and back, notifying once per change', () => {
    const health = createStorageHealth()
    const original = console.warn
    console.warn = () => {}
    let calls = 0
    health.subscribe(() => calls++)
    health.reportFailure('library', new Error('x'))
    health.reportFailure('library', new Error('y'))
    assert.equal(health.getSnapshot(), 'write-failed')
    health.reportRecovered()
    assert.equal(health.getSnapshot(), 'ok')
    assert.equal(calls, 2)
    console.warn = original
  })

  it('never leaves memory-only', () => {
    const health = createStorageHealth('memory-only')
    health.reportRecovered()
    assert.equal(health.getSnapshot(), 'memory-only')
  })
})
