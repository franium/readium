import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createTurns } from './in-turn.ts'

describe('createTurns', () => {
  it('starts each task once the one before ended, even badly, and gives each its own answer', async () => {
    const inTurn = createTurns()
    const steps: string[] = []
    const task = (name: string, ms: number, fails = false) => async () => {
      steps.push(`${name} starts`)
      await new Promise((resolve) => setTimeout(resolve, ms))
      steps.push(`${name} ends`)
      if (fails) throw new Error(name)
      return name
    }
    const answers = await Promise.allSettled([inTurn(task('a', 10, true)), inTurn(task('b', 1)), inTurn(task('c', 0))])
    assert.deepEqual(steps, ['a starts', 'a ends', 'b starts', 'b ends', 'c starts', 'c ends'])
    assert.deepEqual(answers.map((a) => (a.status === 'fulfilled' ? a.value : 'failed')), ['failed', 'b', 'c'])
  })
})
