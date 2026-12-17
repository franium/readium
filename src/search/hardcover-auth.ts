import { useEffect, useState } from 'react'
import { AuthRequest, exchangeCodeAsync, refreshAsync, ResponseError, revokeAsync, type TokenResponse } from 'expo-auth-session'
import * as SecureStore from 'expo-secure-store'
import { createHardcoverSession, HardcoverSignedOutError, type HardcoverTokenSet } from './hardcover-session'

// A public client: the id ships with the app and is not a secret. Registered as a native app with
// read-only scopes, and with the Device Authorization Grant turned off.
const CLIENT_ID = 'ac106459-1b3f-4e68-9070-2d62fc5c40f1'
const REDIRECT_URI = 'readium://oauth/hardcover'
// The catalogue only: Readium shows its ratings and never reads the user's library.
const SCOPES = ['read:catalog:search', 'read:catalog:data']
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

/** Whether Hardcover is connected. Null until the keystore has been read. */
export function useHardcoverConnected(): boolean | null {
  const [connected, setConnected] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    const refresh = () =>
      hardcoverSession.isConnected().then(
        (value) => live && setConnected(value),
        () => live && setConnected(false),
      )
    void refresh()
    const unsubscribe = hardcoverSession.subscribe(() => void refresh())
    return () => {
      live = false
      unsubscribe()
    }
  }, [])
  return connected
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
  const signedIn = toTokenSet(tokens)
  const replaced = await hardcoverSession.save(signedIn)
  // Signing in again leaves the old session unused: end it on Hardcover too,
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
