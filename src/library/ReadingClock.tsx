import { useRouter } from 'expo-router'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { haptic } from '@/ui/haptics'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import type { Book } from './book'
import { useLibrary, useSettings } from './LibraryProvider'
import { activeSession, canTime, newSession, SESSION_KEY, sessionLine, type ActiveSession } from './session'

/** The sitting being timed with this book, if any, and how to begin one: only one runs at a time. */
export function useReadingClock(book: Book | undefined): { session: ActiveSession | null; start: (() => void) | null } {
  const router = useRouter()
  const library = useLibrary()
  const settings = useSettings()
  const showSnackbar = useSnackbar()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const running = activeSession(settings.text(SESSION_KEY), library.get)
  if (!book || !canTime(book)) return { session: null, start: null }
  if (running?.bookId === book.id) return { session: running, start: null }
  return {
    session: null,
    start: () => {
      const other = running && library.get(running.bookId)
      if (other) {
        showSnackbar(`Ya tienes una sesión en marcha con ${other.title}.`, {
          label: 'Ver el libro',
          onPress: () => router.push({ pathname: '/book/[id]', params: { id: other.id } }),
        })
        return
      }
      haptic.confirm()
      settings.setText(SESSION_KEY, JSON.stringify(newSession(book, Date.now())))
    },
  }
}

const TICK_MS = 10_000

/** How long the sitting has been going, kept up to date while it shows. */
export function SessionTime({ session, color }: { session: ActiveSession; color: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = setInterval(tick, TICK_MS)
    // Timers stop in the background.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick()
    })
    return () => {
      clearInterval(timer)
      subscription.remove()
    }
  }, [])
  return (
    <Text variant="labelLarge" color={color}>
      {sessionLine(session, now)}
    </Text>
  )
}
