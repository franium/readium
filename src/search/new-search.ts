/**
 * Buscar stays open as a tab, so whoever opens it for a new search says so: `at` tells one request
 * from the last, even with the same text. Without text it opens ready to type.
 */
export function newSearch(q?: string) {
  const at = String(Date.now())
  return { pathname: '/search', params: q ? { at, q } : { at } } as const
}
