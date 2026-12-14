/**
 * What Readium keeps of a Hardcover sign-in. `expiresAt` is the access token's expiry in ms since the epoch;
 * `scope` lists the granted scopes, space separated (missing in sessions saved before it was recorded).
 */
export type HardcoverTokenSet = { accessToken: string; refreshToken: string; expiresAt: number; scope?: string }

/** Hardcover no longer accepts the stored refresh token (revoked, expired or reused): the user must connect again. */
export class HardcoverSignedOutError extends Error {
  override name = 'HardcoverSignedOutError'
  constructor() {
    super('Hardcover is no longer connected')
  }
}

type SessionStore = { read: () => Promise<string | null>; write: (value: string) => Promise<void>; clear: () => Promise<void> }

type Deps = {
  store: SessionStore
  /** Trades a refresh token for new tokens. Throws HardcoverSignedOutError when Hardcover rejects it. */
  refresh: (refreshToken: string) => Promise<HardcoverTokenSet>
  now: () => number
}

/** Refresh a little before expiry so a request never leaves with a token that dies on the way. */
const EXPIRY_MARGIN_MS = 60_000

function parse(value: string | null): HardcoverTokenSet | null {
  if (!value) return null
  try {
    const tokens = JSON.parse(value) as Partial<HardcoverTokenSet>
    const valid =
      typeof tokens.accessToken === 'string' &&
      typeof tokens.refreshToken === 'string' &&
      typeof tokens.expiresAt === 'number' &&
      (tokens.scope === undefined || typeof tokens.scope === 'string')
    return valid ? (tokens as HardcoverTokenSet) : null
  } catch {
    return null
  }
}

/**
 * The signed-in Hardcover session. Hardcover rotates refresh tokens on every use and revokes the whole session
 * when one is used twice, so refreshes are serialised: concurrent callers share a single refresh.
 */
export function createHardcoverSession({ store, refresh, now }: Deps) {
  const listeners = new Set<(connected: boolean) => void>()
  let pending: Promise<string | null> | null = null
  // The newest tokens, kept in memory too: if the keystore write fails, the rotated refresh token survives.
  let latest: HardcoverTokenSet | null | undefined
  // Bumped by save and signOut, so a refresh that started before them never writes its tokens back.
  let generation = 0

  const read = async () => (latest !== undefined ? latest : parse(await store.read()))

  const notify = (connected: boolean) => listeners.forEach((listener) => listener(connected))

  async function currentAccessToken(): Promise<string | null> {
    const started = generation
    const tokens = await read()
    if (started !== generation || !tokens) return null
    if (tokens.expiresAt - EXPIRY_MARGIN_MS > now()) return tokens.accessToken
    let next: HardcoverTokenSet
    try {
      next = await refresh(tokens.refreshToken)
      // A refresh without scopes keeps the ones of the previous token.
      if (next.scope === undefined && tokens.scope !== undefined) next = { ...next, scope: tokens.scope }
    } catch (error) {
      if (!(error instanceof HardcoverSignedOutError)) throw error
      if (started !== generation) return null
      latest = null
      await store.clear()
      notify(false)
      return null
    }
    if (started !== generation) return null
    latest = next
    await store.write(JSON.stringify(next)).catch(() => {
      // The memory copy keeps the session usable until the app restarts.
    })
    return next.accessToken
  }

  return {
    /** A usable access token, refreshing it when needed; null when Hardcover is not connected. */
    accessToken(): Promise<string | null> {
      pending ??= currentAccessToken().finally(() => {
        pending = null
      })
      return pending
    },

    async isConnected(): Promise<boolean> {
      return (await read()) !== null
    },

    /** The scopes Hardcover granted to this session; empty when unknown. */
    async grantedScopes(): Promise<string[]> {
      return (await read())?.scope?.split(' ').filter(Boolean) ?? []
    },

    /** Stores the tokens of a completed sign-in; resolves the session it replaced, so it can be revoked. */
    async save(tokens: HardcoverTokenSet): Promise<HardcoverTokenSet | null> {
      // A refresh in flight rotates the old refresh token: wait for it, so the one handed back is the live one.
      await pending?.catch(() => null)
      const replaced = await read()
      generation += 1
      latest = tokens
      await store.write(JSON.stringify(tokens))
      notify(true)
      return replaced
    },

    /** Forgets the session; `revoke` receives the refresh token so Hardcover can end it too. */
    async signOut(revoke: (refreshToken: string) => Promise<void>): Promise<void> {
      await pending?.catch(() => null)
      const tokens = await read()
      generation += 1
      latest = null
      try {
        if (tokens) await revoke(tokens.refreshToken)
      } finally {
        await store.clear()
        notify(false)
      }
    },

    subscribe(listener: (connected: boolean) => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
