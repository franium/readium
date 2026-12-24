import { useRouter } from 'expo-router'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { AppState, StyleSheet } from 'react-native'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { useBook, useLibrary, useSettings } from './LibraryProvider'
import { askForSessionNotice } from './SessionNotice'
import { activeSession, canTime, newSession, readingMs, SESSION_KEY, sessionLine, togglePause, type ActiveSession } from './session'

/** The sitting being timed, whatever its book, and its pause. */
export function useRunningSession(): { session: ActiveSession | null; book: Book | undefined; toggle: () => void } {
  const library = useLibrary()
  const settings = useSettings()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const session = activeSession(settings.text(SESSION_KEY), library.get)
  const book = useBook(session?.bookId)
  return {
    session,
    book,
    toggle: () => {
      if (!session) return
      haptic.toggle()
      settings.setText(SESSION_KEY, JSON.stringify(togglePause(session, Date.now())))
    },
  }
}

/** The sitting being timed with this book, if any, and how to begin one: only one runs at a time. */
export function useReadingClock(book: Book | undefined): { session: ActiveSession | null; start: (() => void) | null } {
  const router = useRouter()
  const settings = useSettings()
  const showSnackbar = useSnackbar()
  const { session, book: other } = useRunningSession()
  if (!book || !canTime(book)) return { session: null, start: null }
  if (session?.bookId === book.id) return { session, start: null }
  return {
    session: null,
    start: () => {
      if (other) {
        showSnackbar(`Ya tienes una sesión en marcha con ${other.title}.`, { label: 'Ver el reloj', onPress: () => router.push('/session') })
        return
      }
      haptic.confirm()
      settings.setText(SESSION_KEY, JSON.stringify(newSession(book, Date.now())))
      router.push('/session')
      void askForSessionNotice()
    },
  }
}

/** The time read so far, in milliseconds, on every full second of it; still during a pause. */
export function useReadingMs(session: ActiveSession): number {
  const { at, paused, pausedAt } = session
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (pausedAt !== undefined) return
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const time = Date.now()
      setNow(time)
      clearTimeout(timer)
      // To the next full second, so that none is skipped.
      timer = setTimeout(tick, 1000 - (readingMs({ at, paused }, time) % 1000))
    }
    timer = setTimeout(tick, 0)
    // Timers stop in the background.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick()
    })
    return () => {
      clearTimeout(timer)
      subscription.remove()
    }
  }, [at, paused, pausedAt])
  return readingMs(session, now)
}

/** On a card: how long the sitting has been going. Opens the clock. */
export function SessionTime({ session }: { session: ActiveSession }) {
  const router = useRouter()
  const theme = useTheme()
  const ms = useReadingMs(session)
  // The line only knows of the time read, so it is told as if it had begun just that long ago.
  const line = sessionLine({ at: 0, ...(session.pausedAt !== undefined && { pausedAt: ms }) }, ms)
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityHint="Abre el reloj"
      onPress={() => router.push('/session')}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={[styles.pill, { backgroundColor: theme.inset }]}
    >
      <Icon name={session.pausedAt === undefined ? 'timer' : 'pause'} size={20} color={theme.primary} />
      <Text variant="labelLarge" color={theme.onSurface} style={styles.line}>
        {line}
      </Text>
      <Icon name="chevron_right" size={20} />
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  pill: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.full, overflow: 'hidden' },
  line: { flex: 1 },
})
