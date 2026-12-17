/**
 * OAuth redirects (readium://oauth/...) belong to the sign-in browser session that is waiting for them,
 * not to the router: without this they would open an unmatched route right after signing in.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    const { hostname, pathname } = new URL(path, 'readium://')
    if (hostname === 'oauth' || pathname.startsWith('/oauth/')) return initial ? '/hardcover' : null
    return path
  } catch {
    return path
  }
}
