import { Redirect } from 'expo-router'
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing'
import { useState } from 'react'
import { queryFromShare } from '@/search/shared-text'

/**
 * Where "Compartir con Readium" lands: the shared text (a link to a shop or Goodreads, an ISBN, a
 * title) becomes a search. Read once and cleared, so going back does not search it again.
 */
export default function SharedScreen() {
  const [query] = useState(() => {
    try {
      const text = getSharedPayloads()
        .filter((payload) => payload.shareType === 'text' || payload.shareType === 'url')
        .map((payload) => payload.value)
        .join(' ')
      clearSharedPayloads()
      return queryFromShare(text)
    } catch (error) {
      console.warn('[share] could not read', error)
      return null
    }
  })
  return <Redirect href={query ? { pathname: '/search', params: { q: query } } : '/search'} />
}
