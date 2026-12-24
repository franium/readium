import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native'
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { authorsLine, goalStatus, homeGreeting, homeSummary, largeCoverUrl, type Book, type Shelf } from '@/library/book'
import { GridItem, useGridColumns } from '@/library/BookGrid'
import { useFinishBook } from '@/library/FinishCelebration'
import { GoalDialog } from '@/library/GoalDialog'
import { useBackupTimes, useBooks, useGoal, useLibrary, useReadDays } from '@/library/LibraryProvider'
import { NextInSeries } from '@/library/NextInSeries'
import { SagaNewsCard } from '@/library/SagaNews'
import { dayKey, monthLead, monthSummary, readingWeek, streakCheer, type MonthSummary } from '@/library/month'
import { forecastLine } from '@/library/pace'
import { BookProgress, PageSheet } from '@/library/PageProgress'
import { SessionTime, useReadingClock } from '@/library/ReadingClock'
import { ReadingCalendar } from '@/library/ReadingCalendar'
import { WeekStrip } from '@/library/WeekStrip'
import { backupReminderDue } from '@/transfer/backup'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { EmptyState } from '@/ui/EmptyState'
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
  const books = useBooks()
  const now = useNow()
  const summary = useMemo(() => homeSummary(books, now), [books, now])
  const month = useMemo(() => monthSummary(books, now), [books, now])
  const search = (
    <View style={styles.search}>
      <IconButton icon="search" variant="soft" accessibilityLabel="Buscar libros nuevos" onPress={() => router.push('/search')} />
    </View>
  )

  if (summary.isEmpty) {
    return (
      <Screen title={<Wordmark />} trailing={search}>
        <EmptyState
          icon="auto_stories"
          title="Tu biblioteca empieza aquí"
          body="Busca un libro y guárdalo en Leyendo, Por leer o Leídos. Todo se queda en tu teléfono, sin esperas."
          action={
            <View style={styles.emptyActions}>
              <Button label="Buscar libros" icon="search" size="large" onPress={() => router.push('/search')} />
              <Button label="Importar de Goodreads" variant="text" onPress={() => router.push('/goodreads-import')} />
            </View>
          }
        />
      </Screen>
    )
  }

  const current = summary.reading[0]
  const year = new Date(now).getFullYear()

  return (
    <Screen title={<Wordmark />} trailing={search}>
      <HomeScroll>
        <Text variant="headlineSmall">
          {homeGreeting(summary, now)}
        </Text>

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

        <Animated.View entering={enterUp(80)}>
          <MonthCard summary={month} now={now} />
        </Animated.View>

        <SagaNewsCard now={now} />

        <NextInSeries books={books} now={now}>
          {(rows) => <Section title="Sigue la serie">{rows}</Section>}
        </NextInSeries>

        {summary.waiting.length > 0 ? <WaitingSection books={summary.waiting} /> : null}

        <Animated.View entering={enterUp(120)}>
          <YearCard
            now={now}
            year={year}
            read={summary.readThisYear}
            average={summary.averageRating}
            want={summary.wantCount}
            undated={summary.undatedRead}
          />
        </Animated.View>

        {summary.lastRead.length > 0 ? <BookRowSection title="Últimos leídos" shelf="read" books={summary.lastRead} /> : null}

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

const WAITING_ROWS = 2

/** The first books waiting on Por leer, as Biblioteca shows them. */
function WaitingSection({ books }: { books: Book[] }) {
  const router = useRouter()
  const { columns, coverWidth } = useGridColumns()
  return (
    <Section title="Por leer" action={<SeeAll shelf="want" />}>
      <View style={styles.grid}>
        {books.slice(0, columns * WAITING_ROWS).map((book) => (
          <GridItem key={book.id} book={book} width={coverWidth} byline />
        ))}
      </View>
      <Button label="¿Qué leo ahora?" accessibilityHint="Te propone un libro de Por leer" variant="tonal" icon="auto_stories" onPress={() => router.push('/what-next')} />
    </Section>
  )
}

/** A shelf's covers in a row that runs off the edge, with the whole shelf one tap away. */
function BookRowSection({ title, shelf, books }: { title: string; shelf: Shelf; books: Book[] }) {
  return (
    <Section title={title} action={<SeeAll shelf={shelf} />}>
      <FlatList
        horizontal
        data={books}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.carousel}
        style={styles.bleed}
        renderItem={({ item }) => <BookRowItem book={item} />}
      />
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

function BookRowItem({ book }: { book: Book }) {
  const { coverRef, open } = useOpenBook()
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={book.title}
      onPress={() => open(book)}
      style={styles.carouselItem}
    >
      <Cover ref={coverRef} uri={largeCoverUrl(book.coverUrl)} fallbackUri={book.coverUrl} title={book.title} width={104} />
    </PressableScale>
  )
}

const FEATURE_COVER_WIDTH = 80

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
    <Animated.View entering={enterUp()} style={[styles.feature, { backgroundColor: theme.primaryContainer }]}>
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
          {eyebrow ? (
            <Text variant="labelLarge" color={theme.onPrimaryContainer} style={styles.muted}>
              {eyebrow}
            </Text>
          ) : null}
          <Text variant="titleLarge" emphasized color={theme.onPrimaryContainer} numberOfLines={4}>
            {book.title}
          </Text>
          <Text variant="bodyMedium" color={theme.onPrimaryContainer} numberOfLines={2} style={styles.muted}>
            {authorsLine(book.authors)}
          </Text>
          {mode === 'reading' ? <BookProgress book={book} color={theme.onPrimaryContainer} trackColor={theme.inset} /> : null}
          {forecast ? (
            <Text variant="bodySmall" color={theme.onPrimaryContainer} style={styles.muted}>
              {forecast}
            </Text>
          ) : null}
          {session ? <SessionTime session={session} color={theme.onPrimaryContainer} /> : null}
        </View>
      </PressableScale>
      {mode === 'reading' ? (
        <View style={styles.featureActions}>
          <Button label={session ? 'Terminar sesión' : 'Anotar página'} variant="tonal" onPress={() => setEditingPage(true)} style={styles.featureAction} />
          <Button
            label="Lo terminé"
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
    </Animated.View>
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

const NUMBER_FORMAT = new Intl.NumberFormat('es-ES', { useGrouping: true })

/** The week's streak and the month in a sentence. */
function MonthCard({ summary, now }: { summary: MonthSummary; now: number }) {
  const [readDays, setDayRead] = useReadDays()
  const theme = useTheme()
  const { month, pages, previousMonth, previous } = summary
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
            <Text variant="labelLarge" color={theme.accent}>
              Racha de {plural(streak, 'día', 'días')}
            </Text>
          ) : null}
        </View>
        <View style={styles.monthAction}>
          <IconButton icon="calendar_month" accessibilityLabel="Ver el mes" onPress={() => setMonthOpen(true)} />
        </View>
      </View>
      <WeekStrip days={days} onToggle={toggleDay} onOpenMonth={() => setMonthOpen(true)} />
      {monthOpen ? <ReadingCalendar readDays={readDays} now={now} onToggle={toggleDay} onDismiss={() => setMonthOpen(false)} /> : null}
      {cheer ? (
        <Animated.View entering={enterUp()}>
          <Text variant="titleLarge" color={theme.accent} accessibilityLiveRegion="polite">
            {cheer}
          </Text>
        </Animated.View>
      ) : null}
      <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
        {monthLead(summary)}
        {pages > 0 ? (
          <>
            {' '}
            <Text variant="bodyLarge" emphasized color={theme.onSurface}>
              {NUMBER_FORMAT.format(pages)}
            </Text>
            {pages === 1 ? ' página leída.' : ' páginas leídas.'}
          </>
        ) : null}
        {previous > 0 ? ` En ${previousMonth} leíste ${previous}.` : null}
      </Text>
    </View>
  )
}

const PACE_TEXT: Record<'done' | 'ahead' | 'on-track' | 'behind', (by: number) => string> = {
  done: () => '¡Meta cumplida!',
  ahead: (by) => `Vas ${plural(by, 'libro', 'libros')} por delante del ritmo`,
  'on-track': () => 'Vas al ritmo justo',
  behind: (by) => `Te ${by === 1 ? 'falta' : 'faltan'} ${plural(by, 'libro', 'libros')} para ir al ritmo`,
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
          <IconButton icon="flag" accessibilityLabel={`Cambiar la meta de ${year}`} onPress={() => setEditing(true)} />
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
          <Text variant="labelLarge" color={theme.primary}>
            {PACE_TEXT[status.pace](status.by)}
          </Text>
        </View>
      ) : null}
      {goal === null || average !== null || want === 0 ? (
        <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
          {goal !== null ? (
            average !== null ? (
              <>Tu media es de {strong(`${decimal(average)} sobre 5`)}. </>
            ) : null
          ) : read === 0 ? (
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
            variant="tonal"
            icon="event_available"
            onPress={() => router.push('/mark-read')}
            style={styles.alignStart}
          />
        </View>
      ) : null}
      {goal === null ? (
        <Button
          label="Ponerme una meta"
          variant={undated > 0 ? 'text' : 'tonal'}
          icon="flag"
          onPress={() => setEditing(true)}
          style={[styles.alignStart, undated > 0 && styles.textAction]}
        />
      ) : null}
      {read > 0 ? (
        <Button
          label={`Ver tu ${year} en resumen`}
          variant="text"
          icon="auto_stories"
          onPress={() => router.push({ pathname: '/year/[year]', params: { year: String(year) } })}
          style={[styles.alignStart, styles.textAction]}
        />
      ) : null}
      {editing ? (
        <GoalDialog year={year} onClose={() => setEditing(false)} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Its circle ends on the cards' edge.
  search: { marginRight: spacing.md },
  emptyActions: { alignItems: 'center', gap: spacing.sm },
  content: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.xxl, gap: spacing.xl },
  undated: { gap: spacing.sm },
  textAction: { marginLeft: -spacing.md },
  alignStart: { alignSelf: 'flex-start' },
  section: { gap: spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  // The text button's own padding would push its label in from the content edge.
  sectionAction: { marginRight: -spacing.md },
  feature: { flexGrow: 1, justifyContent: 'space-between', borderRadius: radius.xl, padding: spacing.gutter, gap: spacing.gutter },
  featureMain: { flexDirection: 'row', gap: spacing.lg },
  featureText: { flex: 1, gap: spacing.xs },
  muted: { opacity: 0.8 },
  featureActions: { flexDirection: 'row', gap: spacing.sm },
  featureAction: { flex: 1, paddingHorizontal: spacing.sm },
  month: { borderRadius: radius.xl, padding: spacing.gutter, gap: spacing.lg },
  // The calendar keeps the top right corner; title and streak share the rest, the streak wrapping below when short of room.
  monthTop: { flexDirection: 'row', alignItems: 'flex-start', columnGap: spacing.sm },
  monthHeader: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: spacing.md },
  // The 48dp target reaches into the card's margin, so the glyph sits at the corner without pushing the title down.
  monthAction: { marginTop: -spacing.sm, marginRight: -spacing.md, marginBottom: -spacing.md },
  year: { borderRadius: radius.xl, padding: spacing.gutter, gap: spacing.sm },
  yearHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginVertical: -spacing.sm },
  goal: { gap: spacing.sm, paddingBottom: spacing.xs },
  goalFigure: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  reminder: { borderRadius: radius.card, padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  reminderActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  bleed: { marginHorizontal: -spacing.gutter },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.lg },
  carousel: { paddingHorizontal: spacing.gutter, gap: spacing.md },
  carouselItem: { width: 104 },
  readingCarousel: { paddingHorizontal: spacing.gutter, gap: spacing.md },
  carouselCard: { height: '100%' },
})
