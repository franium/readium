import { useEffect, useState } from 'react'
import { AuthRequest, exchangeCodeAsync, refreshAsync, ResponseError, revokeAsync, type TokenResponse } from 'expo-auth-session'
import * as SecureStore from 'expo-secure-store'
import { createHardcoverSession, HardcoverSignedOutError, type HardcoverTokenSet } from './hardcover-session'

// A public client: the id ships with the app and is not a secret. Registered as a native app with
// read-only scopes (catalog, library, user id), and with the Device Authorization Grant turned off.
const CLIENT_ID = 'ac106459-1b3f-4e68-9070-2d62fc5c40f1'
const REDIRECT_URI = 'readium://oauth/hardcover'
// Catalog for ratings; library and user id (no email) to bring reading progress, read-only.
export const LIBRARY_SCOPE = 'read:library'
const SCOPES = ['read:catalog:search', 'read:catalog:data', LIBRARY_SCOPE, 'read:me:content']
const ISSUER = 'https://api.hardcover.app'
const DISCOVERY = {
  authorizationEndpoint: 'https://hardcover.app/oauth2/authorize',
  tokenEndpoint: 'https://api.hardcover.app/oauth2/token',
  revocationEndpoint: 'https://api.hardcover.app/oauth2/revoke',
}
const STORE_KEY = 'hardcover.session'

function toTokenSet(response: TokenResponse, previousRefreshToken?: string): HardcoverTokenSet {
  const refreshToken = response.refreshToken ?? previousRefreshToken
  if (!refreshToken) throw new Error('Hardcover returned no refresh token')
  // Hardcover access tokens last a week; assume a day if the expiry is ever missing.
  const expiresIn = response.expiresIn ?? 86_400
  return {
    accessToken: response.accessToken,
    refreshToken,
    expiresAt: (response.issuedAt + expiresIn) * 1000,
    ...(response.scope ? { scope: response.scope } : {}),
  }
}

const isRejectedGrant = (error: unknown) =>
  error instanceof ResponseError && (error.code === 'invalid_grant' || error.code === 'invalid_client')

/** The Hardcover sign-in, kept in the OS keystore. Only Readium can read it, and it never leaves the phone. */
export const hardcoverSession = createHardcoverSession({
  store: {
    read: () => SecureStore.getItemAsync(STORE_KEY),
    write: (value) => SecureStore.setItemAsync(STORE_KEY, value),
    clear: () => SecureStore.deleteItemAsync(STORE_KEY),
  },
  async refresh(refreshToken) {
    try {
      return toTokenSet(await refreshAsync({ clientId: CLIENT_ID, refreshToken }, DISCOVERY), refreshToken)
    } catch (error) {
      if (isRejectedGrant(error)) throw new HardcoverSignedOutError()
      throw error
    }
  },
  now: () => Date.now(),
})

export type HardcoverStatus = { connected: boolean; readsProgress: boolean }

async function readStatus(): Promise<HardcoverStatus> {
  const [connected, scopes] = await Promise.all([hardcoverSession.isConnected(), hardcoverSession.grantedScopes()])
  return { connected, readsProgress: connected && scopes.includes(LIBRARY_SCOPE) }
}

/**
 * Whether Hardcover is connected, and whether that session may read reading progress
 * (sessions from before progress sync lack the library scope). Null until the keystore has been read.
 */
export function useHardcoverStatus(): HardcoverStatus | null {
  const [status, setStatus] = useState<HardcoverStatus | null>(null)
  useEffect(() => {
    let live = true
    const refresh = () =>
      readStatus().then(
        (value) => live && setStatus(value),
        () => live && setStatus({ connected: false, readsProgress: false }),
      )
    void refresh()
    const unsubscribe = hardcoverSession.subscribe(() => void refresh())
    return () => {
      live = false
      unsubscribe()
    }
  }, [])
  return status
}

/** Opens Hardcover's consent screen. Resolves true once connected, false when the user cancels or denies. */
export async function connectHardcover(): Promise<boolean> {
  const request = new AuthRequest({ clientId: CLIENT_ID, redirectUri: REDIRECT_URI, scopes: SCOPES, usePKCE: true })
  // promptAsync rejects a response whose state does not match the request.
  const result = await request.promptAsync(DISCOVERY)
  if (result.type !== 'success') {
    // Denying consent is the user's choice, not a failure.
    if (result.type === 'error' && result.params.error !== 'access_denied') {
      throw result.error ?? new Error('Hardcover sign-in failed')
    }
    return false
  }
  // RFC 9207: the code must come from Hardcover itself, not from another server answering on our redirect.
  if (result.params.iss !== ISSUER) throw new Error('Hardcover sign-in answered by an unexpected issuer')
  const code = result.params.code
  if (!code || !request.codeVerifier) throw new Error('Hardcover sign-in returned no authorization code')
  const tokens = await exchangeCodeAsync(
    {
      clientId: CLIENT_ID,
      code,
      redirectUri: REDIRECT_URI,
      extraParams: { code_verifier: request.codeVerifier },
    },
    DISCOVERY,
  )
  // OAuth lets the server omit `scope` when it granted exactly what was asked for.
  const signedIn = toTokenSet(tokens)
  const replaced = await hardcoverSession.save(signedIn.scope ? signedIn : { ...signedIn, scope: SCOPES.join(' ') })
  // Reconnecting (to grant new permissions) leaves the old session unused: end it on Hardcover too,
  // unless Hardcover handed back the same grant.
  if (replaced && replaced.refreshToken !== signedIn.refreshToken) void revokeAsync({ clientId: CLIENT_ID, token: replaced.refreshToken }, DISCOVERY).catch(() => {})
  return true
}

/** Ends the session on Hardcover and forgets it here, even when Hardcover cannot be reached. */
export function disconnectHardcover(): Promise<void> {
  return hardcoverSession.signOut(async (refreshToken) => {
    await revokeAsync({ clientId: CLIENT_ID, token: refreshToken }, DISCOVERY)
  })
}
