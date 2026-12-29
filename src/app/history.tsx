import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { authorsLine, homeSummary, type Book } from '@/library/book'
import { bookCount } from '@/library/group'
import { finishLabel, historyBalance, historyMonths, historyYears, readingHistory, type HistoryEntry, type HistoryMonth } from '@/library/history'
import { MasterpieceBadge } from '@/library/MasterpieceBadge'
import { isMasterpiece } from '@/library/masterpieces'
import { useBooks } from '@/library/LibraryProvider'
import { Appear } from '@/ui/Appear'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { EmptyState } from '@/ui/EmptyState'
import { Figure } from '@/ui/Figure'
import { FilterChip } from '@/ui/FilterChip'
import { Icon } from '@/ui/Icon'
import { fadeIn } from '@/ui/motion'
import { MenuChip } from '@/ui/Menu'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { ratingFigure, ratingText, tenths } from '@/ui/rating'
import { Section } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

const NUMBER_FORMAT = new Intl.NumberFormat('es-ES', { useGrouping: true })
const FAVOURITE = 5

/** Every finished reading, month by month. */
export default function HistoryScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const now = useNow()
  const thisYear = new Date(now).getFullYear()
  /** Null shows every year. */
  const [year, setYear] = useState<number | null>(thisYear)
  const [favourites, setFavourites] = useState(false)
  // This year and the last are one tap away; the rest are in a menu.
  const earlier = useMemo(() => historyYears(books).filter((y) => y < thisYear - 1), [books, thisYear])

  const entries = useMemo(() => readingHistory(books, year), [books, year])
  const rows = useMemo(
    () =>
      historyMonths(favourites ? entries.filter(({ book }) => book.rating === FAVOURITE) : entries).flatMap((month) => [
        month,
        ...month.entries,
      ]),
    [entries, favourites],
  )

  const showYear = (next: number | null) => {
    // Each list starts at its top.
    scrollY.set(0)
    setYear(next)
  }
  const showFavourites = (next: boolean) => {
    scrollY.set(0)
    setFavourites(next)
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title="Historial de lectura"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
        scrollY={scrollY}
        below={
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chips}>
            <View accessibilityRole="radiogroup" accessibilityLabel="Periodo" style={styles.periods}>
              {[thisYear, thisYear - 1, null].map((value) => (
                <FilterChip key={value} label={value === null ? 'Todo' : String(value)} selected={year === value} onPress={() => showYear(value)} />
              ))}
            </View>
            {earlier.length > 0 ? (
              <MenuChip
                label="Otro año"
                placeholder="Otro año"
                icon="calendar_month"
                value={year !== null && earlier.includes(year) ? String(year) : null}
                onChange={(value) => showYear(Number(value))}
                options={earlier.map((y) => ({ value: String(y), label: String(y) }))}
              />
            ) : null}
            <FilterChip
              role="checkbox"
              icon="star"
              label="5 estrellas"
              selected={favourites}
              onPress={() => showFavourites(!favourites)}
            />
          </ScrollView>
        }
      />
      <Appear key={`${year}:${favourites}`} entering={fadeIn()} style={styles.flex}>
        <Animated.FlatList
          showsVerticalScrollIndicator={false}
          data={rows}
          keyExtractor={(row) => ('key' in row ? row.key : row.title)}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            entries.length > 0 ? (
              <>
                <Balance year={year} entries={entries} />
                {year !== null ? (
                  <Button
                    label={`Ver tu ${year} en resumen`}
                    variant="text"
                    icon="auto_stories"
                    onPress={() => router.push({ pathname: '/year/[year]', params: { year: String(year) } })}
                    style={styles.summary}
                  />
                ) : null}
              </>
            ) : undefined
          }
          ListEmptyComponent={
            entries.length > 0 ? (
              <EmptyState
                icon="star"
                title="Ninguno con 5 estrellas"
                body="Los libros que puntúes con 5 estrellas aparecerán aquí."
                action={<Button label="Quitar el filtro" variant="tonal" onPress={() => showFavourites(false)} />}
              />
            ) : (
              <NothingFinished year={year} reading={homeSummary(books, now).reading[0]} />
            )
          }
          renderItem={({ item }) => ('key' in item ? <EntryCard entry={item} /> : <MonthHeader month={item} />)}
        />
      </Appear>
      <PageNavigationBar active="index" />
    </View>
  )
}

/** The period in three figures, whatever the stars filter leaves on the list. */
function Balance({ year, entries }: { year: number | null; entries: readonly HistoryEntry[] }) {
  const theme = useTheme()
  const { finished, pages, averageRating } = useMemo(() => historyBalance(entries), [entries])
  const divider = <View style={[styles.divider, { backgroundColor: theme.onPrimaryContainer }]} />
  return (
    <Section highlighted title={year === null ? 'Balance total' : `Balance de ${year}`}>
      <View style={styles.figures}>
        <Figure centered value={NUMBER_FORMAT.format(finished)} label={finished === 1 ? 'libro' : 'libros'} />
        {divider}
        <Figure centered value={NUMBER_FORMAT.format(pages)} label={pages === 1 ? 'página' : 'páginas'} />
        {divider}
        <Figure
          centered
          icon="star"
          value={averageRating === null ? '—' : tenths(averageRating)}
          label="media"
          accessibilityLabel={averageRating === null ? 'Sin puntuación media' : `Puntuación media, ${tenths(averageRating)} sobre 5`}
        />
      </View>
    </Section>
  )
}

function MonthHeader({ month: { title, entries, pages } }: { month: HistoryMonth }) {
  const theme = useTheme()
  return (
    <View style={styles.month}>
      <Text variant="titleLarge" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="figure" color={theme.onSurfaceVariant}>
        {bookCount(entries.length)}
        {pages > 0 ? ` · ${NUMBER_FORMAT.format(pages)}\u00a0pág.` : ''}
      </Text>
    </View>
  )
}

function EntryCard({ entry }: { entry: HistoryEntry }) {
  const theme = useTheme()
  const { coverRef, open } = useOpenBook()
  const { book } = entry
  const finish = finishLabel(entry)
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[
        book.title,
        authorsLine(book.authors),
        finish,
        book.notes ? 'con reseña' : null,
        book.rating !== null ? ratingText(book.rating) : null,
        isMasterpiece(book) ? 'obra maestra' : null,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Abre el detalle del libro"
      onPress={() => open(book)}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={[styles.card, { backgroundColor: theme.surfaceContainerLow }]}
    >
      <View>
        <Cover ref={coverRef} uri={book.coverUrl} title={book.title} width={64} />
        {isMasterpiece(book) ? <MasterpieceBadge size={24} /> : null}
      </View>
      <View style={styles.text}>
        <Text variant="titleLarge" numberOfLines={2}>
          {book.title}
        </Text>
        <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
          {authorsLine(book.authors)}
        </Text>
        {finish || book.notes || book.rating !== null ? (
          <View style={styles.meta}>
            {finish ? (
              <Text variant="figure" color={theme.onSurfaceVariant}>
                {finish}
              </Text>
            ) : null}
            {book.notes ? <Icon name="description" size={18} /> : null}
            {book.rating !== null ? (
              <View style={styles.rating}>
                <Icon name="star" size={16} filled color={theme.accent} />
                <Text variant="figure" color={theme.accent}>
                  {ratingFigure(book.rating)}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </PressableScale>
  )
}

/** No book finished in the period: on with the one open, or bring the ones read before Readium. */
function NothingFinished({ year, reading }: { year: number | null; reading: Book | undefined }) {
  const router = useRouter()
  const { open } = useOpenBook()
  return (
    <EmptyState
      icon="history"
      title={year === null ? 'Aún no has terminado ninguno' : `Ningún libro terminado en ${year}`}
      body={
        reading
          ? 'Cuando termines el que tienes entre manos, aparecerá aquí.'
          : 'Trae de Goodreads los que ya leíste, con sus fechas y puntuaciones.'
      }
      action={
        reading ? (
          <Button label={`Continuar con ${reading.title}`} icon="auto_stories" onPress={() => open(reading)} />
        ) : (
          <Button label="Importar de Goodreads" icon="import_export" onPress={() => router.push('/goodreads-import')} />
        )
      }
    />
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The row bleeds to the edges, and its padding keeps the chips' 48dp targets inside it.
  chipRow: { marginHorizontal: -spacing.gutter, marginVertical: -spacing.sm },
  chips: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  periods: { flexDirection: 'row', gap: spacing.sm },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.md },
  // The button's own padding would push its label in from the gutter.
  summary: { alignSelf: 'flex-start', marginLeft: -spacing.md, marginTop: spacing.sm },
  figures: { flexDirection: 'row', gap: spacing.sm },
  divider: { width: 1, opacity: 0.2 },
  // Large system text sends the subtotal to its own line.
  month: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: spacing.md,
    paddingTop: spacing.lg,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  text: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, paddingTop: spacing.xs },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 'auto' },
})
