/** What Readium keeps of a Hardcover sign-in. `expiresAt` is the access token's expiry in ms since the epoch. */
export type HardcoverTokenSet = { accessToken: string; refreshToken: string; expiresAt: number }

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
      typeof tokens.accessToken === 'string' && typeof tokens.refreshToken === 'string' && typeof tokens.expiresAt === 'number'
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

  const notify = (connected: boolean) => listeners.forEach((listener) => listener(connected))

  async function currentAccessToken(): Promise<string | null> {
    const tokens = parse(await store.read())
    if (!tokens) return null
    if (tokens.expiresAt - EXPIRY_MARGIN_MS > now()) return tokens.accessToken
    try {
      const next = await refresh(tokens.refreshToken)
      await store.write(JSON.stringify(next))
      return next.accessToken
    } catch (error) {
      if (!(error instanceof HardcoverSignedOutError)) throw error
      await store.clear()
      notify(false)
      return null
    }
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
      return parse(await store.read()) !== null
    },

    /** Stores the tokens of a completed sign-in. */
    async save(tokens: HardcoverTokenSet): Promise<void> {
      await pending?.catch(() => null)
      await store.write(JSON.stringify(tokens))
      notify(true)
    },

    /** Forgets the session; `revoke` receives the refresh token so Hardcover can end it too. */
    async signOut(revoke: (refreshToken: string) => Promise<void>): Promise<void> {
      await pending?.catch(() => null)
      const tokens = parse(await store.read())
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
