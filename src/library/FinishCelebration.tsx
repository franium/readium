import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { Button } from '@/ui/Button'
import { Cookie } from '@/ui/Cookie'
import { Cover } from '@/ui/Cover'
import { DialogFrame } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { RatingInput } from '@/ui/RatingInput'
import { Text } from '@/ui/Text'
import { motion, radius, spacing, useTheme } from '@/ui/theme'
import { largeCoverUrl, type Book } from './book'
import { finishLine } from './finish'
import { useBooks, useLibrary, useSettings } from './LibraryProvider'
import { dayKey } from './month'
import { activeSession, FORGOTTEN_MINUTES, minutesOf, SESSION_KEY } from './session'

const FinishContext = createContext<(id: string) => void>(() => {})

/** Moves a book being read to Leídos, finished today, and celebrates it. */
export function useFinishBook(): (id: string) => void {
  return useContext(FinishContext)
}

/** Holds the celebration above every screen: the card that started it leaves with the book. */
export function FinishProvider({ children }: { children: ReactNode }) {
  const library = useLibrary()
  const settings = useSettings()
  const [before, setBefore] = useState<Book | null>(null)
  /** The day this marked as read, for undo; null when it already was. */
  const [marked, setMarked] = useState<string | null>(null)
  /** The sitting it ended, for undo. */
  const [ended, setEnded] = useState<string | null>(null)
  const finish = useCallback(
    (id: string) => {
      haptic.confirm()
      const previous = library.get(id)
      if (!previous || previous.shelf === 'read') return
      const clock = settings.text(SESSION_KEY)
      const session = activeSession(clock, library.get)
      const timed = session?.bookId === id ? session : null
      if (timed) {
        const minutes = Math.max(1, minutesOf(timed, Date.now()))
        // A clock left running says nothing of how long the end took.
        if (previous.pageCount && minutes <= FORGOTTEN_MINUTES) library.recordSession(id, timed, previous.pageCount, minutes)
        settings.clear(SESSION_KEY)
      }
      setEnded(timed ? clock : null)
      library.move(id, 'read')
      setBefore(previous)
      const today = dayKey(Date.now())
      const already = settings.readDays().includes(today)
      if (!already) settings.setDayRead(today, true)
      setMarked(already ? null : today)
    },
    [library, settings],
  )
  return (
    <FinishContext.Provider value={finish}>
      {children}
      {before ? (
        <Celebration
          id={before.id}
          onClose={() => setBefore(null)}
          onUndo={() => {
            library.restore(before)
            if (marked) settings.setDayRead(marked, false)
            if (ended) settings.setText(SESSION_KEY, ended)
            setBefore(null)
          }}
        />
      ) : null}
    </FinishContext.Provider>
  )
}

function Celebration({ id, onClose, onUndo }: { id: string; onClose: () => void; onUndo: () => void }) {
  const theme = useTheme()
  const library = useLibrary()
  const books = useBooks()
  const book = books.find((b) => b.id === id)
  if (!book) return null
  const ink = theme.onTertiaryContainer
  return (
    <DialogFrame color={theme.tertiaryContainer} onDismiss={onClose}>
      {(leave) => (
        <View style={styles.content}>
          <Stage book={book} />
          <Text variant="headlineMedium" emphasized color={ink} accessibilityRole="header" style={styles.center}>
            ¡Libro terminado!
          </Text>
          <Text variant="bodyLarge" color={ink} style={styles.center}>
            {finishLine(book, books)}
          </Text>
          <View style={styles.rating}>
            <Text variant="labelLarge" color={ink}>
              ¿Qué te pareció?
            </Text>
            <RatingInput
              value={book.rating}
              onChange={(rating) => library.rate(id, rating)}
              color={ink}
              hintColor={ink}
            />
          </View>
          <View style={styles.actions}>
            <Button label="Deshacer" variant="text" onPress={() => leave(onUndo)} />
            <Button label="Listo" onPress={() => leave(onClose)} style={styles.done} />
          </View>
        </View>
      )}
    </DialogFrame>
  )
}

const STAGE = 208
const COVER_WIDTH = 104
const TILT = -5
/** The dialog comes in first; then the book lands and the pieces fly from behind it. */
const LAND_DELAY = 140
const BURST_DELAY = 260
const BURST_MS = 1100

/** The finished book lands on a turning terracotta shape, and pieces of the palette burst out once. */
function Stage({ book }: { book: Book }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const shape = useSharedValue(reduceMotion ? 1 : 0.3)
  const landing = useSharedValue(reduceMotion ? 1 : 0)
  const burst = useSharedValue(0)

  useEffect(() => {
    if (reduceMotion) return
    shape.set(withSpring(1, motion.slowSpatial))
    landing.set(withDelay(LAND_DELAY, withSpring(1, motion.slowSpatial)))
    burst.set(withDelay(BURST_DELAY, withTiming(1, { duration: BURST_MS, easing: Easing.out(Easing.cubic) })))
  }, [reduceMotion, shape, landing, burst])

  const shapeStyle = useAnimatedStyle(() => ({ transform: [{ scale: shape.get() }] }))
  const coverStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, landing.get() * 3),
    transform: [
      { translateY: (1 - landing.get()) * 72 },
      { rotate: `${TILT + (1 - landing.get()) * 18}deg` },
      { scale: 0.7 + 0.3 * landing.get() },
    ],
  }))

  return (
    <View style={styles.stage} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.shape, shapeStyle]}>
        <Cookie size={STAGE} color={theme.accent} />
      </Animated.View>
      {reduceMotion
        ? null
        : PIECES.map((piece, index) => (
            <Piece
              key={index}
              {...piece}
              progress={burst}
              color={[theme.accent, theme.primary, theme.secondaryContainer][index % 3] ?? theme.accent}
            />
          ))}
      <Animated.View style={[styles.cover, coverStyle]}>
        <Cover uri={largeCoverUrl(book.coverUrl)} title={book.title} width={COVER_WIDTH} />
      </Animated.View>
    </View>
  )
}

const PIECE_COUNT = 18

/** Spread evenly around the book, at distances and sizes that look uneven. */
const PIECES = Array.from({ length: PIECE_COUNT }, (_, i) => ({
  angle: (i / PIECE_COUNT) * Math.PI * 2 + (i % 2) * 0.16,
  distance: 118 + ((i * 37) % 5) * 13,
  size: 8 + ((i * 5) % 3) * 3,
  long: i % 3 === 1,
}))

function Piece({
  angle,
  distance,
  size,
  long,
  color,
  progress,
}: (typeof PIECES)[number] & { color: string; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = progress.get()
    return {
      opacity: t === 0 ? 0 : Math.min(1, (1 - t) * 2.5),
      transform: [
        { translateX: Math.cos(angle) * distance * t },
        // They fall a little as they slow down.
        { translateY: Math.sin(angle) * distance * t + 36 * t * t },
        { rotate: `${angle * 57 + t * 220}deg` },
      ],
    }
  })
  return (
    <Animated.View
      style={[styles.piece, { width: size, height: long ? size * 2 : size, backgroundColor: color }, style]}
    />
  )
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: spacing.md },
  center: { textAlign: 'center' },
  stage: { width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  shape: { ...StyleSheet.absoluteFill },
  cover: { boxShadow: '0px 8px 20px rgba(41, 43, 39, 0.32)', borderRadius: radius.sm },
  piece: { position: 'absolute', borderRadius: radius.full },
  rating: { alignItems: 'center', paddingTop: spacing.xs },
  actions: { flexDirection: 'row', alignSelf: 'stretch', gap: spacing.sm },
  done: { flex: 1 },
})
