import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { TimeoutError, withTimeout } from './timeout.ts'

const never = () => new Promise<never>(() => {})

describe('withTimeout', () => {
  it('gives the answer that comes in time', async () => {
    assert.equal(await withTimeout(1000, async () => 'ok'), 'ok')
  })
  it('gives up on a request that never ends, and aborts it', async () => {
    let signal: AbortSignal | undefined
    await assert.rejects(withTimeout(5, (s) => ((signal = s), never())), TimeoutError)
    assert.equal(signal?.aborted, true)
  })
  it('passes on the cancellation of the caller', async () => {
    const outer = new AbortController()
    const request = withTimeout(1000, (signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('cancelled')))), outer.signal)
    outer.abort()
    await assert.rejects(request, /cancelled/)
  })
})
