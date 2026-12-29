import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { BookRow } from '@/library/BookRow'
import { ChallengeRow } from '@/library/ChallengeRow'
import { challengeProgress } from '@/library/challenges'
import { useBooks, useChallengeList, useReadDays } from '@/library/LibraryProvider'
import { yearSummary, type YearSummary } from '@/library/year'
import { yearDays } from '@/library/year-days'
import { DaysLegend, YearDaysGrid } from '@/library/YearDaysGrid'
import { YearShareSheet } from '@/library/YearShare'
import { EmptyState } from '@/ui/EmptyState'
import { Figure } from '@/ui/Figure'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { ratingFigure, ratingText, tenths } from '@/ui/rating'
import { Section } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

const NUMBER_FORMAT = new Intl.NumberFormat('es-ES', { useGrouping: true })
const MONTH_NAME = new Intl.DateTimeFormat('es-ES', { month: 'long' })
const monthName = (month: number) => MONTH_NAME.format(new Date(2026, month, 1))
const INITIALS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

const plural = (count: number, one: string, many: string) => `${NUMBER_FORMAT.format(count)} ${count === 1 ? one : many}`

/** A year of reading, told on one page. */
export default function YearScreen() {
  const params = useLocalSearchParams<{ year: string }>()
  const year = Number(params.year)
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const [readDays] = useReadDays()
  const summary = useMemo(() => yearSummary(books, readDays, year), [books, readDays, year])
  const now = useNow()
  const days = useMemo(() => yearDays(books, readDays, year, now), [books, readDays, year, now])
  const all = useChallengeList()
  const challenges = useMemo(() => all.filter((c) => c.year === year).map((challenge) => ({ challenge, progress: challengeProgress(challenge, books) })), [all, books, year])
  const { finished, pages, averageRating, favourites } = summary
  const facts = factsOf(summary)
  const [sharing, setSharing] = useState(false)

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title={`Tu ${params.year}`}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        scrollY={scrollY}
        trailing={finished > 0 ? <IconButton icon="share" variant="soft" accessibilityLabel="Compartir como imagen" onPress={() => setSharing(true)} /> : undefined}
      />
      {finished === 0 ? (
        <View style={styles.flex}>
          <EmptyState icon="auto_stories" title={`Ningún libro terminado en ${params.year}`} />
        </View>
      ) : (
        <Animated.ScrollView showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={styles.content}>
          <Section highlighted title="Lo que has leído">
            <View style={styles.figures}>
              <Figure centered value={NUMBER_FORMAT.format(finished)} label={finished === 1 ? 'libro' : 'libros'} />
              <Figure centered value={NUMBER_FORMAT.format(pages)} label={pages === 1 ? 'página' : 'páginas'} />
              <Figure
                centered
                icon="star"
                value={averageRating === null ? '—' : tenths(averageRating)}
                label="media"
                accessibilityLabel={averageRating === null ? 'Sin puntuación media' : `Puntuación media, ${tenths(averageRating)} sobre 5`}
              />
            </View>
          </Section>

          {summary.months.some((count) => count > 0) ? (
            <Section title="Mes a mes">
              <Months summary={summary} />
            </Section>
          ) : null}

          {days.read > 0 ? (
            <Section
              title="Día a día"
              trailing={
                <Text variant="figure" color={theme.primary}>
                  {plural(days.read, 'día leyendo', 'días leyendo')}
                </Text>
              }
            >
              <View accessible accessibilityLabel={daysSpoken(days.months)} style={styles.days}>
                <YearDaysGrid days={days} color={theme.primary} ink={theme.onSurfaceVariant} height={11} gap={2} />
                {days.shaded ? <DaysLegend color={theme.primary} ink={theme.onSurfaceVariant} /> : null}
              </View>
            </Section>
          ) : null}

          {challenges.length > 0 ? (
            <Section title="Tus retos">
              {challenges.map(({ challenge, progress }) => (
                <ChallengeRow key={challenge.id} challenge={challenge} progress={progress} onPress={() => router.push({ pathname: '/challenge/[id]', params: { id: challenge.id } })} />
              ))}
            </Section>
          ) : null}

          {facts.length > 0 ? (
            <Section title="Para recordar">
              <View style={styles.facts}>
                {facts.map(({ label, value }) => (
                  <View key={label} accessible>
                    <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
                      {label}
                    </Text>
                    <Text variant="titleLarge">{value}</Text>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          {favourites.length > 0 ? (
            <View style={styles.favourites}>
              <Text variant="titleLarge" accessibilityRole="header">
                Tus mejor valorados
              </Text>
              <View style={styles.rows}>
                {favourites.map((book) => (
                  <BookRow
                    key={book.id}
                    book={book}
                    meta={
                      book.rating === null ? null : (
                        <View accessible accessibilityLabel={ratingText(book.rating)} style={styles.rating}>
                          <Icon name="star" size={16} filled color={theme.accent} />
                          <Text variant="figure" color={theme.accent}>
                            {ratingFigure(book.rating)}
                          </Text>
                        </View>
                      )
                    }
                  />
                ))}
              </View>
            </View>
          ) : null}
        </Animated.ScrollView>
      )}
      <PageNavigationBar active="index" />
      {sharing ? <YearShareSheet year={year} summary={summary} days={days} onClose={() => setSharing(false)} /> : null}
    </View>
  )
}

const daysSpoken = (months: readonly (readonly (number | null)[])[]) =>
  `Días de lectura cada mes: ${months
    .map((month) => month.filter((level) => level).length)
    .flatMap((count, month) => (count > 0 ? [`${monthName(month)}, ${count}`] : []))
    .join('; ')}`

/** Only what there is something to say about. */
function factsOf({ bestMonth, months, author, longest, longestStreak }: YearSummary): { label: string; value: string }[] {
  return [
    bestMonth === null ? null : { label: 'Tu mes más lector', value: `${monthName(bestMonth)}, ${plural(months[bestMonth] ?? 0, 'libro', 'libros')}` },
    author && { label: 'A quien más leíste', value: `${author.name}, ${plural(author.books, 'libro', 'libros')}` },
    longest?.pageCount ? { label: 'El más largo', value: `${longest.title}, ${plural(longest.pageCount, 'página', 'páginas')}` } : null,
    longestStreak > 1 ? { label: 'Tu mejor racha', value: `${longestStreak} días seguidos` } : null,
  ].filter((fact) => fact !== null)
}

const BAR_HEIGHT = 96

/** A bar a month; the one read the most stands out. */
function Months({ summary: { months, bestMonth } }: { summary: YearSummary }) {
  const theme = useTheme()
  const most = Math.max(...months)
  const spoken = months.flatMap((count, month) => (count > 0 ? [`${monthName(month)}, ${count}`] : [])).join('; ')
  return (
    <View accessible accessibilityLabel={`Libros terminados cada mes: ${spoken}`} style={styles.months}>
      {months.map((count, month) => (
        <View key={month} style={styles.month}>
          <Text variant="labelMedium" color={theme.onSurfaceVariant} maxFontSizeMultiplier={1.2}>
            {count > 0 ? count : ' '}
          </Text>
          <View
            style={[
              styles.bar,
              {
                height: count > 0 ? Math.max(8, (count / most) * BAR_HEIGHT) : 2,
                backgroundColor: count === 0 ? theme.outlineVariant : month === bestMonth ? theme.primary : theme.tonal,
              },
            ]}
          />
          <Text variant="labelMedium" color={theme.onSurfaceVariant} maxFontSizeMultiplier={1.2}>
            {INITIALS[month]}
          </Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  figures: { flexDirection: 'row', gap: spacing.sm },
  months: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  month: { flex: 1, alignItems: 'center', gap: spacing.xs },
  bar: { alignSelf: 'stretch', borderRadius: radius.xs },
  days: { gap: spacing.md },
  facts: { gap: spacing.md },
  favourites: { gap: spacing.sm, paddingTop: spacing.sm },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  // The rows bring their own side padding.
  rows: { marginHorizontal: -spacing.gutter },
})
