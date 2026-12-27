import { useRouter } from 'expo-router'
import { useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { authorsLine, FORMAT_LABEL, FORMATS, largeCoverUrl, plainDescription, type Book } from '@/library/book'
import { useBooks, useLibrary } from '@/library/LibraryProvider'
import { titleInSeries, volumeLabel } from '@/library/series'
import { commonTopics, TOPIC_LABEL } from '@/library/topics'
import { ANY_MOOD, fitsMood, inDrawnOrder, LENGTH_LABEL, LENGTHS, readyToRead, type Mood } from '@/library/what-next'
import { newSearch } from '@/search/new-search'
import { Appear } from '@/ui/Appear'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { EmptyState } from '@/ui/EmptyState'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { enterUp } from '@/ui/motion'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

const TOPIC_CHIPS = 6

/** Suggests one waiting book at a time, by lot, among those that fit what the reader feels like. */
export default function WhatNextScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31))
  const [mood, setMood] = useState<Mood>(ANY_MOOD)
  /** How many were passed over. */
  const [turn, setTurn] = useState(0)

  const ready = useMemo(() => inDrawnOrder(readyToRead(books), seed), [books, seed])
  const fitting = useMemo(() => ready.filter((book) => fitsMood(book, mood)), [ready, mood])
  // Only what some book has: a chip that finds nothing is of no use.
  const topics = useMemo(() => commonTopics(ready, TOPIC_CHIPS), [ready])
  const lengths = LENGTHS.filter((length) => ready.some((book) => fitsMood(book, { ...ANY_MOOD, length })))
  const formats = FORMATS.filter((format) => ready.some((book) => book.format === format))
  const book = fitting[turn % Math.max(1, fitting.length)]

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const change = (next: Partial<Mood>) => {
    scrollY.set(0)
    setMood({ ...mood, ...next })
    setTurn(0)
  }

  const start = ({ id }: Book) => {
    haptic.confirm()
    const before = library.move(id, 'reading')
    router.replace({ pathname: '/book/[id]', params: { id } })
    showSnackbar('A Leyendo, empezado hoy.', before ? { label: 'Deshacer', onPress: () => library.restore(before) } : undefined)
  }
  const keepForLater = (chosen: Book) => {
    haptic.confirm()
    library.setNextUp(chosen.id, true)
    goBack()
    showSnackbar('Será tu próxima lectura', { label: 'Deshacer', onPress: () => library.restore(chosen) })
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar prominent title="¿Qué leo ahora?" onBack={goBack} scrollY={scrollY} />
      <Animated.ScrollView showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} style={styles.flex} contentContainerStyle={styles.content}>
        {ready.length === 0 ? (
          <EmptyState
            icon="bookmark"
            title="No hay nada que proponerte"
            body="Aquí salen los libros de Por leer que ya tienes en casa. Los de tu lista de deseos y los prestados no cuentan."
            action={<Button label="Buscar libros" variant="tonal" icon="search" onPress={() => router.dismissTo(newSearch())} />}
          />
        ) : (
          <>
            {book ? (
              <>
                <Suggestion key={book.id} book={book} onStart={() => start(book)} onLater={() => keepForLater(book)} />
                {fitting.length > 1 ? (
                  <Button
                    label="Proponme otro"
                    icon="replay"
                    variant="outlined"
                    onPress={() => setTurn(turn + 1)}
                    accessibilityHint={`Hay ${fitting.length} libros que encajan`}
                  />
                ) : (
                  <Text variant="bodyMedium" color={theme.onSurfaceVariant} style={styles.center}>
                    Es el único que encaja.
                  </Text>
                )}
              </>
            ) : (
              <EmptyState
                icon="search"
                title="Ninguno encaja"
                body="Prueba con menos filtros. Los libros sin tema, páginas o formato apuntados no salen al filtrar por ellos."
                action={<Button label="Quitar los filtros" variant="tonal" onPress={() => change(ANY_MOOD)} />}
              />
            )}
            <View style={styles.filters}>
              {topics.length > 0 ? (
                <Chips label="Tema">
                  {topics.map((topic) => (
                    <FilterChip key={topic} role="checkbox" label={TOPIC_LABEL[topic]} selected={mood.topic === topic} onPress={() => change({ topic: mood.topic === topic ? null : topic })} />
                  ))}
                </Chips>
              ) : null}
              {lengths.length > 1 ? (
                <Chips label="Longitud">
                  {lengths.map((length) => (
                    <FilterChip key={length} role="checkbox" label={LENGTH_LABEL[length]} selected={mood.length === length} onPress={() => change({ length: mood.length === length ? null : length })} />
                  ))}
                </Chips>
              ) : null}
              {formats.length > 0 ? (
                <Chips label="Formato">
                  {formats.map((format) => (
                    <FilterChip key={format} role="checkbox" label={FORMAT_LABEL[format]} selected={mood.format === format} onPress={() => change({ format: mood.format === format ? null : format })} />
                  ))}
                </Chips>
              ) : null}
            </View>
          </>
        )}
      </Animated.ScrollView>
      <PageNavigationBar active="index" />
    </View>
  )
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={styles.filter}>
      <Text variant="titleSmall" color={theme.onSurfaceVariant}>
        {label}
      </Text>
      <View style={styles.chips}>{children}</View>
    </View>
  )
}

function Suggestion({ book, onStart, onLater }: { book: Book; onStart: () => void; onLater: () => void }) {
  const theme = useTheme()
  const { coverRef, open } = useOpenBook()
  const ink = theme.onPrimaryContainer
  const facts = [
    book.series ? [book.series.name, volumeLabel(book.series)].filter(Boolean).join(', ') : null,
    book.pageCount ? `${book.pageCount} páginas` : null,
    ...(book.topics ?? []).map((topic) => TOPIC_LABEL[topic]),
  ].filter(Boolean)
  return (
    <Appear entering={enterUp()} style={[styles.card, { backgroundColor: theme.primaryContainer }]}>
      <PressableScale accessibilityRole="button" accessibilityLabel={`${book.title}, ${authorsLine(book.authors)}`} accessibilityHint="Abre el detalle del libro" onPress={() => open(book)} pressedScale={0.98} style={styles.book}>
        <Cover ref={coverRef} uri={largeCoverUrl(book.coverUrl)} fallbackUri={book.coverUrl} title={book.title} width={112} />
        <View style={styles.text}>
          <Text variant="titleLarge" emphasized color={ink} numberOfLines={4}>
            {titleInSeries(book.title, book.series)}
          </Text>
          <Text variant="bodyMedium" color={ink} numberOfLines={2}>
            {authorsLine(book.authors)}
          </Text>
          <Text variant="bodySmall" color={ink} style={styles.muted}>
            {facts.join(' · ')}
          </Text>
        </View>
      </PressableScale>
      {book.description ? (
        <Text variant="bodyMedium" color={ink} numberOfLines={4}>
          {plainDescription(book.description)}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button label="Empezar a leer" icon="menu_book" onPress={onStart} />
        {book.nextUp === undefined ? <Button label="Leerlo a continuación" variant="text" icon="flag" onPress={onLater} style={{ backgroundColor: theme.inset }} /> : null}
      </View>
    </Appear>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.xl },
  filters: { gap: spacing.lg },
  filter: { gap: spacing.md },
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg },
  card: { borderRadius: radius.xl, padding: spacing.gutter, gap: spacing.lg },
  book: { flexDirection: 'row', gap: spacing.lg },
  text: { flex: 1, gap: spacing.xs },
  muted: { opacity: 0.8 },
  actions: { gap: spacing.sm },
  center: { textAlign: 'center' },
})
