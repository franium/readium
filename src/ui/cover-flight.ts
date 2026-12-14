import { useRouter } from 'expo-router'
import { useCallback, useRef, type ComponentRef } from 'react'
import type { View } from 'react-native'

export type Rect = { x: number; y: number; width: number; height: number }

type Launch = { id: string; uri: string | null; title: string; rect: Rect; at: number }

/** A launch older than this belongs to an earlier tap: the book screen opens without a flight. */
const FRESH_MS = 1000

let pending: Launch | null = null

/** The cover a book screen should fly in from, consumed once so a re-render never replays it. */
export function takeCoverLaunch(id: string, now = Date.now()): Launch | null {
  const launch = pending
  pending = null
  if (!launch || launch.id !== id || now - launch.at > FRESH_MS) return null
  return launch
}

type CoverView = ComponentRef<typeof View>

/**
 * Opens a book from a cover on screen: records where the cover sits so the book screen can grow
 * it into its hero (M3 container transform), then navigates.
 */
export function useOpenBook() {
  const router = useRouter()
  const coverRef = useRef<CoverView>(null)
  const open = useCallback(
    (book: { id: string; coverUrl: string | null; title: string }) => {
      const go = () => router.push({ pathname: '/book/[id]', params: { id: book.id } })
      const cover = coverRef.current
      if (!cover) return go()
      cover.measureInWindow((x, y, width, height) => {
        pending = width > 0 ? { id: book.id, uri: book.coverUrl, title: book.title, rect: { x, y, width, height }, at: Date.now() } : null
        go()
      })
    },
    [router],
  )
  return { coverRef, open }
}
