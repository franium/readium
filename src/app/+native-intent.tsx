/**
 * Shares from other apps go to the screen that reads them. OAuth redirects (readium://oauth/...) belong to the sign-in browser session that is waiting for them,
 * not to the router: without this they would open an unmatched route right after signing in.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    const { hostname, pathname, search } = new URL(path, 'readium://')
    if (hostname === 'oauth' || pathname.startsWith('/oauth/')) return initial ? '/hardcover' : null
    // Text shared from another app ("Compartir con Readium") arrives as readium://expo-sharing.
    if (hostname === 'expo-sharing') return '/shared'
    // The widget and the app's shortcut open Buscar ready to type.
    if (hostname === 'search' && !search) return `/search?at=${Date.now()}`
    return path
  } catch {
    return path
  }
}
