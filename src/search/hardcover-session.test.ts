import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createHardcoverSession, HardcoverSignedOutError, type HardcoverTokenSet } from './hardcover-session.ts'

const HOUR = 3_600_000

function memoryStore(initial: string | null = null) {
  let value = initial
  const writes: (string | null)[] = []
  return {
    store: {
      read: async () => value,
      write: async (next: string) => {
        value = next
        writes.push(next)
      },
      clear: async () => {
        value = null
        writes.push(null)
      },
    },
    get value() {
      return value
    },
    writes,
  }
}

const saved = (tokens: HardcoverTokenSet) => JSON.stringify(tokens)

describe('createHardcoverSession', () => {
  it('is signed out with nothing stored', async () => {
    const session = createHardcoverSession({ store: memoryStore().store, refresh: async () => assert.fail('no refresh'), now: () => 0 })
    assert.equal(await session.accessToken(), null)
    assert.equal(await session.isConnected(), false)
  })

  it('saves a new sign-in and hands out its access token while fresh', async () => {
    const memory = memoryStore()
    const session = createHardcoverSession({ store: memory.store, refresh: async () => assert.fail('no refresh'), now: () => 0 })
    await session.save({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 24 * HOUR })
    assert.equal(await session.accessToken(), 'hc_at_1')
    assert.equal(await session.isConnected(), true)
    assert.deepEqual(JSON.parse(memory.value ?? ''), { accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 24 * HOUR })
  })

  it('refreshes an expiring token once, keeping the rotated refresh token', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: HOUR }))
    const used: string[] = []
    const session = createHardcoverSession({
      store: memory.store,
      refresh: async (refreshToken) => {
        used.push(refreshToken)
        return { accessToken: 'hc_at_2', refreshToken: 'hc_rt_2', expiresAt: 200 * HOUR }
      },
      now: () => HOUR - 30_000,
    })
    const tokens = await Promise.all([session.accessToken(), session.accessToken(), session.accessToken()])
    assert.deepEqual(tokens, ['hc_at_2', 'hc_at_2', 'hc_at_2'])
    assert.deepEqual(used, ['hc_rt_1'])
    assert.equal(JSON.parse(memory.value ?? '').refreshToken, 'hc_rt_2')
    assert.equal(await session.accessToken(), 'hc_at_2')
    assert.deepEqual(used, ['hc_rt_1'])
  })

  it('forgets the session when Hardcover rejects the refresh token', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 0 }))
    const session = createHardcoverSession({
      store: memory.store,
      refresh: async () => {
        throw new HardcoverSignedOutError()
      },
      now: () => HOUR,
    })
    assert.equal(await session.accessToken(), null)
    assert.equal(memory.value, null)
    assert.equal(await session.isConnected(), false)
  })

  it('keeps the session when the refresh fails for another reason, and tries again later', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 0 }))
    let attempts = 0
    const session = createHardcoverSession({
      store: memory.store,
      refresh: async () => {
        attempts += 1
        if (attempts === 1) throw new Error('Network request failed')
        return { accessToken: 'hc_at_2', refreshToken: 'hc_rt_2', expiresAt: 200 * HOUR }
      },
      now: () => HOUR,
    })
    await assert.rejects(session.accessToken(), /Network request failed/)
    assert.equal(JSON.parse(memory.value ?? '').refreshToken, 'hc_rt_1')
    assert.equal(await session.accessToken(), 'hc_at_2')
  })

  it('treats an unreadable stored value as signed out', async () => {
    const memory = memoryStore('{not json')
    const session = createHardcoverSession({ store: memory.store, refresh: async () => assert.fail('no refresh'), now: () => 0 })
    assert.equal(await session.accessToken(), null)
  })

  it('signs out, handing the refresh token over for revocation', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 24 * HOUR }))
    const session = createHardcoverSession({ store: memory.store, refresh: async () => assert.fail('no refresh'), now: () => 0 })
    const revoked: string[] = []
    await session.signOut(async (token) => {
      revoked.push(token)
    })
    assert.deepEqual(revoked, ['hc_rt_1'])
    assert.equal(memory.value, null)
  })

  it('still forgets the session when revocation fails', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 24 * HOUR }))
    const session = createHardcoverSession({ store: memory.store, refresh: async () => assert.fail('no refresh'), now: () => 0 })
    await assert.rejects(
      session.signOut(async () => {
        throw new Error('offline')
      }),
      /offline/,
    )
    assert.equal(memory.value, null)
  })

  it('tells listeners when the connection changes', async () => {
    const memory = memoryStore()
    const session = createHardcoverSession({ store: memory.store, refresh: async () => assert.fail('no refresh'), now: () => 0 })
    const seen: boolean[] = []
    session.subscribe((connected) => seen.push(connected))
    await session.save({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: HOUR })
    await session.signOut(async () => {})
    assert.deepEqual(seen, [true, false])
  })

  it('does not bring the session back when a refresh finishes after signing out', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 0 }))
    let finishRefresh: (tokens: HardcoverTokenSet) => void = () => {}
    let startedRefresh: () => void = () => {}
    const refreshing = new Promise<void>((resolve) => (startedRefresh = resolve))
    let startedRevoke: () => void = () => {}
    const revoking = new Promise<void>((resolve) => (startedRevoke = resolve))
    const session = createHardcoverSession({
      store: memory.store,
      refresh: () =>
        new Promise((resolve) => {
          finishRefresh = resolve
          startedRefresh()
        }),
      now: () => HOUR,
    })
    let finishRevoke: () => void = () => {}
    const signingOut = session.signOut(
      () =>
        new Promise<void>((resolve) => {
          finishRevoke = resolve
          startedRevoke()
        }),
    )
    await revoking
    const lookup = session.accessToken()
    await Promise.race([refreshing, lookup])
    finishRefresh({ accessToken: 'hc_at_2', refreshToken: 'hc_rt_2', expiresAt: 200 * HOUR })
    finishRevoke()
    await signingOut
    assert.equal(await lookup, null)
    assert.equal(memory.value, null)
    assert.equal(await session.isConnected(), false)
  })

  it('keeps the rotated refresh token in memory when the keystore write fails', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 0 }))
    const used: string[] = []
    let clock = HOUR
    const failing = {
      ...memory.store,
      write: async () => {
        throw new Error('keystore unavailable')
      },
    }
    const session = createHardcoverSession({
      store: failing,
      refresh: async (refreshToken) => {
        used.push(refreshToken)
        return { accessToken: `hc_at_${used.length + 1}`, refreshToken: `hc_rt_${used.length + 1}`, expiresAt: clock + HOUR }
      },
      now: () => clock,
    })
    assert.equal(await session.accessToken(), 'hc_at_2')
    clock += 2 * HOUR
    assert.equal(await session.accessToken(), 'hc_at_3')
    assert.deepEqual(used, ['hc_rt_1', 'hc_rt_2'])
  })

  it('remembers the granted scopes, keeping them across refreshes that do not repeat them', async () => {
    const memory = memoryStore()
    let clock = 0
    const session = createHardcoverSession({
      store: memory.store,
      refresh: async () => ({ accessToken: 'hc_at_2', refreshToken: 'hc_rt_2', expiresAt: clock + 200 * HOUR }),
      now: () => clock,
    })
    assert.deepEqual(await session.grantedScopes(), [])
    await session.save({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: HOUR, scope: 'read:catalog:data read:library' })
    clock = 2 * HOUR
    assert.equal(await session.accessToken(), 'hc_at_2')
    assert.deepEqual(await session.grantedScopes(), ['read:catalog:data', 'read:library'])
    assert.equal(JSON.parse(memory.value ?? '').scope, 'read:catalog:data read:library')
  })

  it('treats a session saved before scopes were recorded as having none', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 24 * HOUR }))
    const session = createHardcoverSession({ store: memory.store, refresh: async () => assert.fail('no refresh'), now: () => 0 })
    assert.equal(await session.isConnected(), true)
    assert.deepEqual(await session.grantedScopes(), [])
  })

  it('hands back the session a new sign-in replaces, so it can be revoked', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 24 * HOUR }))
    const session = createHardcoverSession({ store: memory.store, refresh: async () => assert.fail('no refresh'), now: () => 0 })
    const replaced = await session.save({ accessToken: 'hc_at_2', refreshToken: 'hc_rt_2', expiresAt: 24 * HOUR })
    assert.equal(replaced?.refreshToken, 'hc_rt_1')
    assert.equal(await session.save({ accessToken: 'hc_at_3', refreshToken: 'hc_rt_3', expiresAt: 24 * HOUR }).then((r) => r?.refreshToken), 'hc_rt_2')
  })

  it('waits for a refresh in flight before saving a new sign-in', async () => {
    const memory = memoryStore(saved({ accessToken: 'hc_at_1', refreshToken: 'hc_rt_1', expiresAt: 0 }))
    let finishRefresh: (tokens: HardcoverTokenSet) => void = () => {}
    let startedRefresh: () => void = () => {}
    const refreshing = new Promise<void>((resolve) => (startedRefresh = resolve))
    const session = createHardcoverSession({
      store: memory.store,
      refresh: () =>
        new Promise((resolve) => {
          finishRefresh = resolve
          startedRefresh()
        }),
      now: () => HOUR,
    })
    const lookup = session.accessToken()
    await refreshing
    const saving = session.save({ accessToken: 'hc_at_new', refreshToken: 'hc_rt_new', expiresAt: 200 * HOUR })
    finishRefresh({ accessToken: 'hc_at_2', refreshToken: 'hc_rt_2', expiresAt: 200 * HOUR })
    assert.equal(await lookup, 'hc_at_2')
    assert.equal((await saving)?.refreshToken, 'hc_rt_2')
    assert.equal(JSON.parse(memory.value ?? '').refreshToken, 'hc_rt_new')
  })
})
