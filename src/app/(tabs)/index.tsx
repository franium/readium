import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { Avatar } from '@/library/Avatar'
import { authorsLine, goalStatus, homeGreeting, homeSummary, largeCoverUrl, type Book, type Shelf } from '@/library/book'
import { GridItem, useGridColumns } from '@/library/BookGrid'
import { ChallengeRow } from '@/library/ChallengeRow'
import { challengeProgress, yearsWithRoom } from '@/library/challenges'
import { useFinishBook } from '@/library/FinishCelebration'
import { GoalDialog } from '@/library/GoalDialog'
import { useBackupTimes, useBooks, useChallengeList, useGoal, useLibrary, useReadDays } from '@/library/LibraryProvider'
import { NextInSeries } from '@/library/NextInSeries'
import { SagaNewsCard } from '@/library/SagaNews'
import { dayKey, monthFigures, monthSummary, readingWeek, streakCheer, type MonthSummary } from '@/library/month'
import { forecastLine } from '@/library/pace'
import { LeadingProgress, PageSheet, SharePill } from '@/library/PageProgress'
import { SessionTime, useReadingClock } from '@/library/ReadingClock'
import { ReadingCalendar } from '@/library/ReadingCalendar'
import { WeekStrip } from '@/library/WeekStrip'
import { newSearch } from '@/search/new-search'
import { backupReminderDue } from '@/transfer/backup'
import { Appear } from '@/ui/Appear'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { EmptyState } from '@/ui/EmptyState'
import { Icon } from '@/ui/Icon'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { enterUp } from '@/ui/motion'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { decimal } from '@/ui/rating'
import { Screen, useScreenScroll } from '@/ui/Screen'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { useNow } from '@/ui/useNow'
import { Wordmark } from '@/ui/Wordmark'

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

export default function HomeScreen() {
  const router = useRouter()
  const theme = useTheme()
  const books = useBooks()
  const now = useNow()
  const summary = useMemo(() => homeSummary(books, now), [books, now])
  const month = useMemo(() => monthSummary(books, now), [books, now])
  const actions = (
    <View style={styles.actions}>
      <PressableScale accessibilityRole="button" accessibilityLabel="Perfil y ajustes" onPress={() => router.push('/profile')} haptic pressedScale={0.94} style={styles.avatar}>
        <Avatar size={48} />
      </PressableScale>
    </View>
  )

  if (summary.isEmpty) {
    return (
      <Screen title={<Wordmark />} trailing={actions}>
        <EmptyState
          icon="auto_stories"
          title="Tu biblioteca empieza aquí"
          body="Busca un libro y guárdalo en Leyendo, Por leer o Leídos. Todo se queda en tu teléfono, sin esperas."
          action={
            <View style={styles.emptyActions}>
              <Button label="Buscar libros" icon="search" size="large" onPress={() => router.navigate(newSearch())} />
              <Button label="Importar de Goodreads" variant="text" onPress={() => router.push('/goodreads-import')} />
            </View>
          }
        />
      </Screen>
    )
  }

  const current = summary.reading[0]
  const year = new Date(now).getFullYear()
  const { hello, line } = homeGreeting(summary, now)
  const whatNext =
    // With a book in hand the question can wait, on Por leer.
    summary.wantCount > 0 && !current ? (
      <Button label="¿Qué leo ahora?" accessibilityHint="Te propone un libro de Por leer" variant="tonal" icon="auto_stories" onPress={() => router.push('/what-next')} />
    ) : null

  return (
    <Screen title={<Wordmark />} trailing={actions}>
      <HomeScroll>
        <View>
          <Text variant="headlineMedium" accessibilityRole="header">
            {hello}
          </Text>
          {/* In the face with tabular figures. */}
          <Text variant="figure" color={theme.onSurfaceVariant}>
            {line}
          </Text>
        </View>

        {/* A single book carries its title inside the card. */}
        {current && summary.reading.length === 1 ? (
          <FeatureCard book={current} mode="reading" eyebrow="Leyendo ahora" />
        ) : current ? (
          <Section
            title="Leyendo ahora"
            action={<SeeAll shelf="reading" />}
          >
            <ReadingCarousel books={summary.reading} />
          </Section>
        ) : summary.next ? (
          <Section title="Tu próxima lectura" action={<ChooseNext />}>
            <FeatureCard book={summary.next} mode="next" />
          </Section>
        ) : null}

        <Appear entering={enterUp(80)}>
          <MonthCard summary={month} active={summary.reading.length} now={now} />
        </Appear>

        <SagaNewsCard now={now} />

        <NextInSeries books={books} now={now}>
          {(rows) =>
            rows ? (
              <Section title="Sigue la serie">
                {rows}
                {whatNext}
              </Section>
            ) : (
              whatNext
            )
          }
        </NextInSeries>

        <Appear entering={enterUp(120)}>
          <YearCard
            now={now}
            year={year}
            read={summary.readThisYear}
            average={summary.averageRating}
            want={summary.wantCount}
            undated={summary.undatedRead}
          />
        </Appear>

        <ChallengesCard books={books} year={year} now={now} />

        {summary.lastRead.length > 0 ? <LastRead books={summary.lastRead} /> : null}

        {/* Last: a housekeeping nudge must not push the reading summary down. */}
        <BackupReminder count={books.length} now={now} />
      </HomeScroll>
    </Screen>
  )
}

function HomeScroll({ children }: { children: React.ReactNode }) {
  const { inset, onScroll } = useScreenScroll()
  return (
    <Animated.ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      style={{ marginTop: -inset }}
      contentContainerStyle={[styles.content, { paddingTop: inset + spacing.gutter }]}
    >
      {children}
    </Animated.ScrollView>
  )
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text variant="titleLarge" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        {action ? <View style={styles.sectionAction}>{action}</View> : null}
      </View>
      {children}
    </View>
  )
}

/** The next book is the one chosen on its page; without one, the oldest waiting. */
function ChooseNext() {
  const router = useRouter()
  return <Button label="Elegir otra" variant="text" onPress={() => router.navigate({ pathname: '/library', params: { shelf: 'want' } })} />
}

function SeeAll({ shelf }: { shelf: Shelf }) {
  const router = useRouter()
  return (
    <Button
      label="Ver todos"
      variant="text"
      onPress={() => router.navigate({ pathname: '/library', params: { shelf } })}
    />
  )
}

/** Two rows of covers on a phone. */
const LAST_READ_ROWS = 2

/** The latest finished books, three to a row on a phone, with the whole shelf one tap away. */
function LastRead({ books }: { books: Book[] }) {
  const { columns, coverWidth } = useGridColumns()
  return (
    <Section title="Últimos leídos" action={<SeeAll shelf="read" />}>
      <View style={styles.grid}>
        {books.slice(0, columns * LAST_READ_ROWS).map((book) => (
          <GridItem key={book.id} book={book} width={coverWidth} byline="title" />
        ))}
      </View>
    </Section>
  )
}

const CAROUSEL_PEEK = 40

/**
 * M3 hero carousel: one book in focus with the next one peeking, snapping a card at a time.
 * Cards away from the focus settle back a step, so the one in your hands reads first.
 */
function ReadingCarousel({ books }: { books: Book[] }) {
  const { width } = useWindowDimensions()
  const itemWidth = width - spacing.gutter * 2 - CAROUSEL_PEEK
  const step = itemWidth + spacing.md
  const scrollX = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollX.set(event.contentOffset.x)
  })
  return (
    <Animated.FlatList
      keyboardShouldPersistTaps="handled"
      horizontal
      data={books}
      keyExtractor={(item) => item.id}
      onScroll={onScroll}
      scrollEventThrottle={16}
      snapToInterval={step}
      decelerationRate="fast"
      disableIntervalMomentum
      showsHorizontalScrollIndicator={false}
      style={styles.bleed}
      contentContainerStyle={styles.readingCarousel}
      renderItem={({ item, index }) => (
        <CarouselCard index={index} step={step} scrollX={scrollX} width={itemWidth}>
          <FeatureCard book={item} mode="reading" />
        </CarouselCard>
      )}
    />
  )
}

function CarouselCard({
  index,
  step,
  scrollX,
  width,
  children,
}: {
  index: number
  step: number
  scrollX: SharedValue<number>
  width: number
  children: React.ReactNode
}) {
  const focus = useAnimatedStyle(() => {
    const distance = Math.min(1, Math.abs(scrollX.get() - index * step) / step)
    return { transform: [{ scale: 1 - distance * 0.06 }], opacity: 1 - distance * 0.25 }
  })
  return <Animated.View style={[{ width }, styles.carouselCard, focus]}>{children}</Animated.View>
}

const FEATURE_COVER_WIDTH = 104

/** The one hero moment of Inicio: the book in your hands, or the one waiting next. */
function FeatureCard({ book, mode, eyebrow }: { book: Book; mode: 'reading' | 'next'; eyebrow?: string }) {
  const theme = useTheme()
  const library = useLibrary()
  const finishBook = useFinishBook()
  const { coverRef, open: openBook } = useOpenBook()
  const open = () => openBook(book)
  const [editingPage, setEditingPage] = useState(false)
  const now = useNow()
  const forecast = mode === 'reading' ? forecastLine(book, now) : null
  const { session } = useReadingClock(book)

  return (
    <Appear entering={enterUp()} style={[styles.feature, { backgroundColor: theme.primaryContainer }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${book.title}, ${authorsLine(book.authors)}`}
        accessibilityHint="Abre el detalle del libro"
        onPress={open}
        pressedScale={0.98}
        style={styles.featureMain}
      >
        <Cover ref={coverRef} uri={largeCoverUrl(book.coverUrl)} title={book.title} width={FEATURE_COVER_WIDTH} />
        <View style={styles.featureText}>
          {mode === 'reading' ? (
            <View style={styles.eyebrow}>
              {eyebrow ? (
                <Text variant="labelLarge" color={theme.onPrimaryContainer}>
                  {eyebrow}
                </Text>
              ) : null}
              <SharePill book={book} />
            </View>
          ) : null}
          <Text variant="titleLarge" emphasized color={theme.onPrimaryContainer} numberOfLines={4}>
            {book.title}
          </Text>
          <Text variant="bodyMedium" color={theme.onPrimaryContainer} numberOfLines={2} style={styles.muted}>
            {authorsLine(book.authors)}
          </Text>
          {mode === 'reading' ? <LeadingProgress book={book} color={theme.onPrimaryContainer} trackColor={theme.inset} /> : null}
          {forecast ? (
            <Text variant="bodySmall" color={theme.onPrimaryContainer} style={styles.muted}>
              {forecast}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {session ? <SessionTime session={session} /> : null}
      {mode === 'reading' ? (
        <View style={styles.featureActions}>
          {/* The page is noted every day, and a book finished once: the daily one leads. */}
          <Button label={session ? 'Terminar sesión' : 'Anotar página'} onPress={() => setEditingPage(true)} style={styles.featureAction} />
          <Button
            label="Lo terminé"
            variant="tonal"
            onPress={() => finishBook(book.id)}
            style={styles.featureAction}
          />
        </View>
      ) : (
        <Button
          label="Empezar a leer"
          icon="menu_book"
          onPress={() => {
            haptic.confirm()
            library.move(book.id, 'reading')
          }}
        />
      )}
      {editingPage ? <PageSheet book={book} session={session} onClose={() => setEditingPage(false)} /> : null}
    </Appear>
  )
}

/** A nudge to export a copy: the library lives only on this phone. */
function BackupReminder({ count, now }: { count: number; now: number }) {
  const router = useRouter()
  const theme = useTheme()
  const { lastExportAt, snoozedAt, snooze } = useBackupTimes()
  if (!backupReminderDue(count, lastExportAt, snoozedAt, now)) return null
  return (
    <View style={[styles.reminder, { backgroundColor: theme.tertiaryContainer }]}>
      <Text variant="titleSmall" color={theme.onTertiaryContainer}>
        {lastExportAt ? 'Hace tiempo que no guardas una copia' : 'Guarda una copia de tus libros'}
      </Text>
      <Text variant="bodyMedium" color={theme.onTertiaryContainer}>
        Tu biblioteca solo vive en este teléfono. Una copia en Drive o en tus archivos la protege si lo pierdes o cambias de móvil.
      </Text>
      <View style={styles.reminderActions}>
        <Button label="Ahora no" variant="text" onPress={() => snooze(Date.now())} />
        <Button label="Guardar copia" variant="tonal" onPress={() => router.push('/backup')} />
      </View>
    </View>
  )
}

/** The week and its streak, and the month in two figures. */
function MonthCard({ summary, active, now }: { summary: MonthSummary; /** Books being read now. */ active: number; now: number }) {
  const [readDays, setDayRead] = useReadDays()
  const theme = useTheme()
  const { month } = summary
  const figures = monthFigures(summary, active)
  const { days, streak } = readingWeek(readDays, now)
  const [monthOpen, setMonthOpen] = useState(false)
  const toggleDay = (date: number, read: boolean) => setDayRead(dayKey(date), read)
  // Said on the day it is reached, not again the next morning.
  const cheer = days.some((day) => day.when === 'today' && day.read) ? streakCheer(streak) : null
  return (
    <View style={[styles.month, { backgroundColor: theme.surfaceContainerLow }]}>
      <View style={styles.monthTop}>
        <View style={styles.monthHeader}>
          <Text variant="titleLarge" accessibilityRole="header">
            Tu {month}
          </Text>
          {streak > 0 ? (
            <View style={styles.streak}>
              <Icon name="local_fire_department" size={20} color={theme.accent} />
              <Text variant="labelLarge" color={theme.accent}>
                Racha de {plural(streak, 'día', 'días')}
              </Text>
            </View>
          ) : null}
        </View>
        <IconButton icon="calendar_month" variant="tonal" accessibilityLabel="Ver el mes" onPress={() => setMonthOpen(true)} />
      </View>
      <WeekStrip days={days} onToggle={toggleDay} onOpenMonth={() => setMonthOpen(true)} />
      {monthOpen ? <ReadingCalendar readDays={readDays} now={now} onToggle={toggleDay} onDismiss={() => setMonthOpen(false)} /> : null}
      {cheer ? (
        <Appear entering={enterUp()}>
          <Text variant="titleLarge" color={theme.accent} accessibilityLiveRegion="polite">
            {cheer}
          </Text>
        </Appear>
      ) : null}
      <View style={[styles.figures, { borderTopColor: theme.outlineVariant }]}>
        <Text variant="figure" style={styles.flex}>
          {figures.books}
        </Text>
        <View style={[styles.divider, { backgroundColor: theme.outlineVariant }]} />
        <Text variant="figure" accessibilityLabel={`${figures.pages.replace('págs.', 'páginas').replace('pág.', 'página')} este mes`}>
          {figures.pages}
        </Text>
      </View>
    </View>
  )
}

const PACE_TEXT: Record<'done' | 'ahead' | 'on-track' | 'behind', (by: number) => string> = {
  done: () => '¡Meta cumplida!',
  ahead: (by) => `Vas ${plural(by, 'libro', 'libros')} por delante del ritmo`,
  'on-track': () => 'Vas al ritmo justo',
  behind: (by) => `Te ${by === 1 ? 'falta' : 'faltan'} ${plural(by, 'libro', 'libros')} para ir al ritmo`,
}

/** This year's challenges, and those prepared for the next. A year that ends takes its own with it, met or not. */
function ChallengesCard({ books, year, now }: { books: readonly Book[]; year: number; now: number }) {
  const router = useRouter()
  const theme = useTheme()
  const all = useChallengeList()
  const challenges = useMemo(
    () => all.filter((challenge) => challenge.year >= year).map((challenge) => ({ challenge, progress: challengeProgress(challenge, books) })),
    [all, books, year],
  )
  if (challenges.length === 0) return null
  return (
    <View style={[styles.year, { backgroundColor: theme.surfaceContainerLow }]}>
      <View style={styles.yearHeader}>
        <Text variant="titleLarge" accessibilityRole="header" style={styles.flex}>
          Tus retos
        </Text>
        {yearsWithRoom(all, now).length > 0 ? <IconButton icon="add" variant="tonal" accessibilityLabel="Ponerme otro reto" onPress={() => router.push('/new-challenge')} /> : null}
      </View>
      {challenges.map(({ challenge, progress }) => (
        <ChallengeRow
          key={challenge.id}
          challenge={challenge}
          progress={progress}
          upcoming={challenge.year > year}
          onPress={() => router.push({ pathname: '/challenge/[id]', params: { id: challenge.id } })}
        />
      ))}
    </View>
  )
}

function YearCard({
  now,
  year,
  read,
  average,
  want,
  undated,
}: {
  now: number
  year: number
  read: number
  average: number | null
  want: number
  /** Read books with no finish date: they exist but no year counts them. */
  undated: number
}) {
  const router = useRouter()
  const theme = useTheme()
  const [goal] = useGoal(year)
  const dared = useChallengeList().some((challenge) => challenge.year >= year)
  const [editing, setEditing] = useState(false)
  const status = goal === null ? null : goalStatus(goal, read, now)
  const strong = (text: string) => (
    <Text variant="bodyLarge" emphasized color={theme.onSurface}>
      {text}
    </Text>
  )
  return (
    <View style={[styles.year, { backgroundColor: theme.surfaceContainerLow }]}>
      <View style={styles.yearHeader}>
        <Text variant="titleLarge" accessibilityRole="header" style={styles.flex}>
          Tu {year}
        </Text>
        {goal !== null ? (
          <IconButton icon="flag" variant="tonal" accessibilityLabel={`Cambiar la meta de ${year}`} onPress={() => setEditing(true)} />
        ) : null}
      </View>
      {goal !== null && status ? (
        <View style={styles.goal}>
          <View style={styles.goalFigure} accessible accessibilityLabel={`${read} de ${plural(goal, 'libro', 'libros')}`}>
            <Text variant="displayMedium" color={theme.primary}>
              {read}
            </Text>
            <Text variant="titleMedium" color={theme.onSurfaceVariant}>
              de {plural(goal, 'libro', 'libros')}
            </Text>
          </View>
          <ProgressBar value={status.ratio} label={`Meta de ${year}: ${read} de ${goal}`} height={12} growIn />
          <View style={styles.pace}>
            <View style={[styles.pacePill, { backgroundColor: theme.secondaryContainer }]}>
              <Text variant="labelLarge" color={theme.onSecondaryContainer}>
                {PACE_TEXT[status.pace](status.by)}
              </Text>
            </View>
            {average !== null ? (
              <View style={styles.average} accessible accessibilityLabel={`Tu media es de ${decimal(average)} sobre 5`}>
                <Text variant="figure">{decimal(average)}</Text>
                <Icon name="star" size={18} filled color={theme.accent} />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {goal === null || want === 0 ? (
        <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
          {goal !== null ? null : read === 0 ? (
            <>Aún no has terminado ningún libro este año. </>
          ) : (
            <>
              Has leído {strong(plural(read, 'libro', 'libros'))}
              {average !== null ? <>, con una media de {strong(`${decimal(average)} sobre 5`)}</> : null}.{' '}
            </>
          )}
          {want === 0 ? 'Tu lista Por leer está vacía.' : null}
        </Text>
      ) : null}
      {undated > 0 ? (
        <View style={styles.undated}>
          <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
            {undated === 1
              ? '1 libro de Leídos no tiene fecha de fin y no cuenta en ningún año.'
              : `${undated} libros de Leídos no tienen fecha de fin y no cuentan en ningún año.`}
          </Text>
          <Button
            label={`Marcar los de ${year}`}
            // It may stay for good, with books of other years: it must not outweigh the goal.
            variant="text"
            icon="event_available"
            onPress={() => router.push('/mark-read')}
            style={[styles.alignStart, styles.textAction]}
          />
        </View>
      ) : null}
      {goal === null ? (
        <Button
          label="Ponerme una meta"
          variant="tonal"
          icon="flag"
          onPress={() => setEditing(true)}
          style={styles.alignStart}
        />
      ) : null}
      {read > 0 ? (
        <Button
          label={`Ver tu ${year} en resumen`}
          variant="text"
          trailingIcon="arrow_forward"
          onPress={() => router.push({ pathname: '/year/[year]', params: { year: String(year) } })}
          style={[styles.alignStart, styles.textAction]}
        />
      ) : null}
      {/* Once there is one, they have a card of their own. */}
      {dared ? null : (
        <Button label="Ponerme un reto" variant="text" trailingIcon="arrow_forward" onPress={() => router.push('/new-challenge')} style={[styles.alignStart, styles.textAction]} />
      )}
      <View style={styles.yearLinks}>
        <Button label="Historial" variant="tonal" size="small" icon="history" onPress={() => router.push('/history')} style={styles.yearLink} />
        <Button label="Estadísticas" variant="tonal" size="small" icon="bar_chart" onPress={() => router.push('/stats')} style={styles.yearLink} />
      </View>
      {editing ? (
        <GoalDialog year={year} onClose={() => setEditing(false)} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Its circle ends on the cards' edge.
  actions: { flexDirection: 'row', gap: spacing.sm, marginRight: spacing.md },
  avatar: { borderRadius: radius.full, overflow: 'hidden' },
  emptyActions: { alignItems: 'center', gap: spacing.sm },
  content: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.xxl, gap: spacing.xl },
  undated: { gap: spacing.xs },
  textAction: { marginLeft: -spacing.md },
  alignStart: { alignSelf: 'flex-start' },
  section: { gap: spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  // The text button's own padding would push its label in from the content edge.
  sectionAction: { marginRight: -spacing.md },
  feature: { flexGrow: 1, justifyContent: 'space-between', borderRadius: radius.xl, padding: spacing.gutter, gap: spacing.gutter },
  featureMain: { flexDirection: 'row', gap: spacing.lg },
  featureText: { flex: 1, gap: spacing.xs },
  eyebrow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  muted: { opacity: 0.8 },
  featureActions: { flexDirection: 'row', gap: spacing.sm },
  featureAction: { flex: 1, paddingHorizontal: spacing.sm },
  month: { borderRadius: radius.xl, padding: spacing.gutter, gap: spacing.lg },
  monthTop: { flexDirection: 'row', alignItems: 'center', columnGap: spacing.md },
  monthHeader: { flex: 1 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  figures: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, borderTopWidth: 1, paddingTop: spacing.lg },
  divider: { width: 1, alignSelf: 'stretch' },
  year: { borderRadius: radius.xl, padding: spacing.gutter, gap: spacing.sm },
  yearHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  // One under the other with large text.
  yearLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.xs },
  yearLink: { flexGrow: 1, flexBasis: 130, paddingHorizontal: spacing.md },
  goal: { gap: spacing.sm, paddingBottom: spacing.xs },
  pace: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingTop: spacing.xs },
  pacePill: { flexShrink: 1, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: 6 },
  average: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  goalFigure: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  reminder: { borderRadius: radius.card, padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  reminderActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  bleed: { marginHorizontal: -spacing.gutter },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.lg },
  readingCarousel: { paddingHorizontal: spacing.gutter, gap: spacing.md },
  carouselCard: { height: '100%' },
})
