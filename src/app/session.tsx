import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Line } from 'react-native-svg'
import { authorsLine, largeCoverUrl, progressLine, type Book } from '@/library/book'
import { useFinishBook } from '@/library/FinishCelebration'
import { PageSheet } from '@/library/PageProgress'
import { useReadingMs, useRunningSession } from '@/library/ReadingClock'
import { titleInSeries } from '@/library/series'
import { clockText, sessionLine, type ActiveSession } from '@/library/session'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { IconButton } from '@/ui/IconButton'
import { enterUp } from '@/ui/motion'
import { Text } from '@/ui/Text'
import { fontFamily, spacing, tabular, useTheme } from '@/ui/theme'

/** The sitting being timed, over the whole screen: the book, the clock and what to do with it. */
export default function SessionScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const finishBook = useFinishBook()
  const { session, book, toggle } = useRunningSession()
  const [ending, setEnding] = useState(false)

  // Saved, discarded, or the book finished: there is nothing left to show here.
  const over = !session || !book
  useEffect(() => {
    if (!over) return
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }, [over, router])
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))

  if (!session || !book) return <View style={[styles.flex, { backgroundColor: theme.primaryContainer }]} />

  const paused = session.pausedAt !== undefined
  const cover = largeCoverUrl(book.coverUrl)
  return (
    <View style={[styles.flex, { backgroundColor: theme.primaryContainer }]}>
      {cover ? <Image source={{ uri: cover }} blurRadius={60} contentFit="cover" style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: theme.isDark ? 0.22 : 0.16 }]} /> : null}
      <View style={[styles.bar, { paddingTop: insets.top + spacing.sm }]}>
        <IconButton icon="keyboard_arrow_down" variant="soft" accessibilityLabel="Salir del reloj, sin pararlo" onPress={leave} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <BookHeader book={book} />
        <Clock session={session} />
        <View style={styles.actions}>
          <View style={styles.pair}>
            <Button label={paused ? 'Seguir' : 'Pausar'} icon={paused ? 'play_arrow' : 'pause'} size="large" variant="tonal" onPress={toggle} style={styles.action} />
            <Button label="Terminar" icon="check" size="large" onPress={() => setEnding(true)} style={styles.action} />
          </View>
          <Button label="He acabado el libro" variant="text" onPress={() => finishBook(book.id)} />
          <Text variant="bodySmall" color={theme.onPrimaryContainer} style={styles.hint}>
            Puedes salir o apagar la pantalla: el reloj sigue.
          </Text>
        </View>
      </ScrollView>
      {ending ? <PageSheet book={book} session={session} onClose={() => setEnding(false)} /> : null}
    </View>
  )
}

function BookHeader({ book }: { book: Book }) {
  const theme = useTheme()
  const ink = theme.onPrimaryContainer
  const progress = progressLine(book)
  return (
    <Animated.View entering={enterUp()} style={styles.book}>
      <Cover uri={largeCoverUrl(book.coverUrl)} fallbackUri={book.coverUrl} title={book.title} width={96} style={styles.cover} />
      <Text variant="titleLarge" emphasized color={ink} numberOfLines={2} accessibilityRole="header" style={styles.center}>
        {titleInSeries(book.title, book.series)}
      </Text>
      <Text variant="bodyMedium" color={ink} numberOfLines={1} style={[styles.center, styles.muted]}>
        {[authorsLine(book.authors), progress].filter(Boolean).join(' · ')}
      </Text>
    </Animated.View>
  )
}

const TICKS = 60
const MAX_SIZE = 312

/** Sixty strokes that fill a second at a time around the time read. Its size is fixed, so its text does not follow the system's. */
function Clock({ session }: { session: ActiveSession }) {
  const theme = useTheme()
  const { width, height } = useWindowDimensions()
  const size = Math.min(width - spacing.xl * 2, height * 0.38, MAX_SIZE)
  const ms = useReadingMs(session)
  const paused = session.pausedAt !== undefined
  const second = Math.floor(ms / 1000) % TICKS
  const ink = theme.onPrimaryContainer
  const text = clockText(ms)
  const digits = size * (text.length > 5 ? 0.21 : 0.28)
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={sessionLine({ at: 0, ...(paused && { pausedAt: ms }) }, ms)}
      style={[styles.clock, { width: size, height: size }]}
    >
      <Svg width={size} height={size} viewBox="-100 -100 200 200" style={StyleSheet.absoluteFill}>
        {Array.from({ length: TICKS }, (_, i) => {
          const angle = (i / TICKS) * Math.PI * 2 - Math.PI / 2
          const [x, y] = [Math.cos(angle), Math.sin(angle)]
          const inner = i % 5 === 0 ? 82 : 87
          const on = i <= second && ms >= 1000
          return (
            <Line
              key={i}
              x1={x * inner}
              y1={y * inner}
              x2={x * 96}
              y2={y * 96}
              stroke={on ? theme.primary : ink}
              strokeOpacity={on ? (paused ? 0.45 : 1) : 0.18}
              strokeWidth={3}
              strokeLinecap="round"
            />
          )
        })}
      </Svg>
      <Text allowFontScaling={false} color={ink} style={[tabular, styles.digits, { fontSize: digits, lineHeight: digits * 1.15 }, paused && styles.faded]}>
        {text}
      </Text>
      <Text variant="labelLarge" allowFontScaling={false} color={ink} style={styles.muted}>
        {paused ? 'En pausa' : 'Leyendo'}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Past its edges, where the blur fades out.
  backdrop: { transform: [{ scale: 1.25 }] },
  bar: { flexDirection: 'row', paddingHorizontal: spacing.gutter },
  // Spread over the screen; with little room or large text, it scrolls.
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'space-evenly', gap: spacing.xl, paddingHorizontal: spacing.gutter },
  book: { alignItems: 'center', gap: spacing.xs },
  cover: { marginBottom: spacing.md, boxShadow: '0px 8px 24px rgba(41, 43, 39, 0.24)' },
  center: { textAlign: 'center' },
  muted: { opacity: 0.8 },
  clock: { alignItems: 'center', justifyContent: 'center' },
  digits: { fontFamily: fontFamily.titleBold },
  faded: { opacity: 0.55 },
  actions: { alignSelf: 'stretch', gap: spacing.sm },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1, flexBasis: 140, paddingHorizontal: spacing.md },
  hint: { textAlign: 'center', opacity: 0.8 },
})
