import { useEffect, useState } from 'react'
import { coverPixels } from '@/widgets/cover-pixels'
import { pillTintOf, type PillTint } from '@/widgets/tint'

/** Of the covers already looked at; null for a grey one, which has no colour to give. */
const known = new Map<string, PillTint | null>()

/** The colour of a cover for the pills of its book; null until known, and when it has none. */
export function useCoverTint(coverUrl: string | null): PillTint | null {
  const [found, setFound] = useState<{ coverUrl: string; tint: PillTint | null } | null>(null)
  useEffect(() => {
    if (!coverUrl || known.has(coverUrl)) return
    let current = true
    coverPixels(coverUrl)
      .then((pixels) => {
        const tint = pillTintOf(pixels)
        known.set(coverUrl, tint)
        if (current) setFound({ coverUrl, tint })
      })
      // Offline, or a cover that does not exist: the next visit tries again.
      .catch((error: unknown) => {
        if (__DEV__) console.warn('[cover] no colours', error)
      })
    return () => {
      current = false
    }
  }, [coverUrl])
  if (!coverUrl) return null
  return found?.coverUrl === coverUrl ? found.tint : (known.get(coverUrl) ?? null)
}
