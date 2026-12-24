import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { FORMAT_LABEL, FORMATS, formatDuration } from '@/library/book'
import { useBooks } from '@/library/LibraryProvider'
import { timedReading } from '@/library/session'
import { readerStatistics } from '@/library/stats'
import { EmptyState } from '@/ui/EmptyState'
import { Figure } from '@/ui/Figure'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { tenths } from '@/ui/rating'
import { Section } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { radius, spacing, tabular, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

const NUMBER_FORMAT = new Intl.NumberFormat('es-ES', { useGrouping: true })
const plural = (n: number, one: string, many: string) => `${NUMBER_FORMAT.format(n)} ${n === 1 ? one : many}`

/** What the reader has read over the years. */
export default function StatsScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const now = useNow()
  const stats = useMemo(() => readerStatistics(books, now), [books, now])
  const timed = useMemo(() => timedReading(books, now), [books, now])
  const most = Math.max(1, ...stats.years.map((y) => y.books))
  const formats = FORMATS.filter((format) => stats.formats[format])

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar prominent title="Estadísticas" onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} scrollY={scrollY} />
      {stats.years.length === 0 && timed.total === 0 ? (
        <View style={styles.flex}>
          <EmptyState icon="history" title="Aún no hay nada que contar" body="Cuando termines tus primeros libros, aquí verás cómo lees año a año." />
        </View>
      ) : (
        <Animated.ScrollView showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={styles.content}>
          <Section highlighted title="Tu forma de leer">
            <View style={styles.figures}>
              <Figure centered value={stats.pagesPerDay === null ? '—' : NUMBER_FORMAT.format(stats.pagesPerDay)} label="páginas al día" accessibilityLabel={stats.pagesPerDay === null ? 'Sin páginas anotadas este mes' : `${stats.pagesPerDay} páginas al día este mes`} />
              <Figure centered value={stats.medianDays === null ? '—' : NUMBER_FORMAT.format(stats.medianDays)} label="días por libro" />
              <Figure centered icon="star" value={stats.averageRating === null ? '—' : tenths(stats.averageRating)} label="media" />
            </View>
            <Text variant="bodySmall" color={theme.onPrimaryContainer}>
              {stats.paceDays === 1 ? 'Páginas de hoy' : `Páginas al día en los últimos ${stats.paceDays} días`}, según las que anotas. Los días por libro son lo habitual: la mitad tardan menos.
            </Text>
          </Section>

          {timed.total > 0 ? (
            <Section title="Tiempo de lectura">
              <Facts
                items={[
                  { label: 'Este mes', value: formatDuration(timed.month) },
                  { label: 'En total', value: formatDuration(timed.total) },
                  ...(timed.pagesPerHour === null ? [] : [{ label: 'Ritmo medio', value: `${NUMBER_FORMAT.format(Math.max(1, Math.round(timed.pagesPerHour)))} pág. por hora` }]),
                ]}
              />
              <Text variant="bodySmall" color={theme.onSurfaceVariant} style={styles.note}>
                Solo cuenta las sesiones que cronometras.
              </Text>
            </Section>
          ) : null}

          {stats.years.length > 0 ? (
            <Section title="Año a año">
              <View style={styles.years}>
                {stats.years.map(({ year, books: count, pages }) => (
                  <PressableScale
                    key={year}
                    accessibilityRole="button"
                    accessibilityLabel={`${year}: ${plural(count, 'libro', 'libros')}, ${plural(pages, 'página', 'páginas')}`}
                    accessibilityHint="Abre el resumen del año"
                    onPress={() => router.push({ pathname: '/year/[year]', params: { year: String(year) } })}
                    pressedScale={0.98}
                    rippleColor={theme.ripple}
                    style={styles.year}
                  >
                    <Text variant="figure" style={styles.yearLabel}>
                      {year}
                    </Text>
                    <View style={[styles.track, { backgroundColor: theme.surfaceContainerHigh }]}>
                      <View style={[styles.bar, { width: `${(count / most) * 100}%`, backgroundColor: theme.primary }]} />
                    </View>
                    <Text variant="figure" color={theme.onSurfaceVariant} style={[styles.count, tabular]}>
                      {count}
                    </Text>
                  </PressableScale>
                ))}
              </View>
            </Section>
          ) : null}

          {stats.topics.length > 0 ? (
            <Section title="Lo que más lees">
              <Ranking items={stats.topics.map(({ label, books: count }) => ({ label, count }))} />
            </Section>
          ) : null}

          {stats.authors.length > 0 ? (
            <Section title="Tus autores">
              <Ranking items={stats.authors.map(({ name, books: count }) => ({ label: name, count }))} />
            </Section>
          ) : null}

          {formats.length > 0 ? (
            <Section title="Cómo lees">
              <Ranking items={formats.map((format) => ({ label: FORMAT_LABEL[format], count: stats.formats[format] ?? 0 }))} />
            </Section>
          ) : null}
        </Animated.ScrollView>
      )}
      <PageNavigationBar active="profile" />
    </View>
  )
}

function Ranking({ items }: { items: { label: string; count: number }[] }) {
  return <Facts items={items.map(({ label, count }) => ({ label, value: plural(count, 'libro', 'libros') }))} />
}

/** A line each: what it is, and its figure at the end. */
function Facts({ items }: { items: { label: string; value: string }[] }) {
  const theme = useTheme()
  return (
    <View style={styles.ranking}>
      {items.map(({ label, value }) => (
        <View key={label} accessible accessibilityLabel={`${label}, ${value}`} style={styles.rankRow}>
          <Text variant="bodyLarge" numberOfLines={1} style={styles.flex}>
            {label}
          </Text>
          <Text variant="figure" color={theme.onSurfaceVariant}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  figures: { flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.sm },
  years: { gap: spacing.xs },
  year: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, borderRadius: radius.sm },
  yearLabel: { width: 48 },
  track: { flex: 1, height: 12, borderRadius: radius.full, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: radius.full },
  count: { minWidth: 28, textAlign: 'right' },
  note: { paddingTop: spacing.sm },
  ranking: { gap: spacing.sm, paddingTop: spacing.xs },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 32 },
})
