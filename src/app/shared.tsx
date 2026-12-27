import { useFocusEffect, useRouter } from 'expo-router'
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing'
import { useCallback, useState } from 'react'
import { newSearch } from '@/search/new-search'
import { queryFromShare } from '@/search/shared-text'

/**
 * Where "Compartir con Readium" lands: the shared text (a link to a shop or Goodreads, an ISBN, a
 * title) becomes a search. Read once and cleared, so going back does not search it again.
 */
export default function SharedScreen() {
  const router = useRouter()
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
  // Not a `Redirect`: replacing this page would open the tabs a second time over the ones below.
  useFocusEffect(useCallback(() => router.dismissTo(newSearch(query ?? undefined)), [router, query]))
  return null
}
