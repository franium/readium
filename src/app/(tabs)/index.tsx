import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { authorsLine, GOAL_MAX, goalStatus, homeSummary, isValidGoal, type Book } from '@/library/book'
import { useBackupTimes, useBooks, useGoal, useLibrary } from '@/library/LibraryProvider'
import { PageProgress } from '@/library/PageProgress'
import { backupReminderDue } from '@/transfer/backup'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { EmptyState } from '@/ui/EmptyState'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { NumberDialog } from '@/ui/NumberDialog'
import { enterUp } from '@/ui/motion'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { RatingStars } from '@/ui/RatingStars'
import { Screen, useScreenScroll } from '@/ui/Screen'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

export default function HomeScreen() {
  const router = useRouter()
  const books = useBooks()
  // Read once per mount: the year only matters at day granularity.
  const [now] = useState(() => Date.now())
  const summary = useMemo(() => homeSummary(books, now), [books, now])

  if (summary.isEmpty) {
    return (
      <Screen title="Readium">
        <EmptyState
          icon="auto_stories"
          title="Tu biblioteca empieza aquí"
          body="Busca un libro y guárdalo en Leyendo, Por leer o Leídos. Todo se queda en tu teléfono, sin esperas."
          action={
            <View style={styles.emptyActions}>
              <Button label="Buscar libros" icon="search" size="large" onPress={() => router.navigate('/search')} />
              <Button label="Importar de Goodreads" variant="text" onPress={() => router.push('/transfer')} />
            </View>
          }
        />
      </Screen>
    )
  }

  const current = summary.reading[0]
  const year = new Date(now).getFullYear()

  return (
    <Screen title="Readium">
      <HomeScroll>
        {current ? (
          <Section title="Leyendo ahora">
            <FeatureCard book={current} mode="reading" />
            {summary.reading.length > 1 ? (
              <Button
                label={`Y ${plural(summary.reading.length - 1, 'libro más', 'libros más')}`}
                variant="text"
                onPress={() => router.navigate({ pathname: '/library', params: { shelf: 'reading' } })}
                style={styles.alignStart}
              />
            ) : null}
          </Section>
        ) : summary.next ? (
          <Section title="Tu próxima lectura">
            <FeatureCard book={summary.next} mode="next" />
          </Section>
        ) : null}

        <Animated.View entering={enterUp(80)}>
          <YearCard
            now={now}
            year={year}
            read={summary.readThisYear}
            average={summary.averageRating}
            want={summary.wantCount}
            undated={summary.undatedRead}
          />
        </Animated.View>

        {summary.lastRead.length > 0 ? (
          <Section
            title="Últimos leídos"
            action={
              <Button
                label="Ver todos"
                variant="text"
                onPress={() => router.navigate({ pathname: '/library', params: { shelf: 'read' } })}
              />
            }
          >
            <FlatList
              horizontal
              data={summary.lastRead}
              keyExtractor={(item) => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carousel}
              style={styles.bleed}
              renderItem={({ item }) => (
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={`${item.title}${item.rating ? `, ${item.rating} de 5` : ''}`}
                  onPress={() => router.push({ pathname: '/book/[id]', params: { id: item.id } })}
                  style={styles.carouselItem}
                >
                  <Cover uri={item.coverUrl} title={item.title} width={104} />
                  {item.rating ? <RatingStars value={item.rating} size={14} /> : null}
                </PressableScale>
              )}
            />
          </Section>
        ) : null}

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
      onScroll={onScroll}
      scrollEventThrottle={16}
      style={{ marginTop: -inset }}
      contentContainerStyle={[styles.content, { paddingTop: inset }]}
    >
      {children}
    </Animated.ScrollView>
  )
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text variant="titleMedium" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  )
}

/** The one hero moment of Inicio: the book in your hands, or the one waiting next. */
function FeatureCard({ book, mode }: { book: Book; mode: 'reading' | 'next' }) {
  const router = useRouter()
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const open = () => router.push({ pathname: '/book/[id]', params: { id: book.id } })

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
        <Cover uri={book.coverUrl} title={book.title} width={96} style={styles.featureCover} />
        <View style={styles.featureText}>
          <Text variant="titleLarge" emphasized color={theme.onPrimaryContainer} numberOfLines={3}>
            {book.title}
          </Text>
          <Text variant="bodyMedium" color={theme.onPrimaryContainer} numberOfLines={2} style={styles.muted}>
            {authorsLine(book.authors)}
          </Text>
        </View>
      </PressableScale>
      {mode === 'reading' ? <PageProgress book={book} tone="card" /> : null}
      {mode === 'reading' ? (
        <Button
          label="Lo terminé"
          icon="check"
          onPress={() => {
            haptic.confirm()
            library.move(book.id, 'read')
            showSnackbar('¡A Leídos! ¿Qué te pareció?', { label: 'Puntuar', onPress: open })
          }}
        />
      ) : (
        <Button
          label="Empezar a leer"
          icon="auto_stories"
          onPress={() => {
            haptic.confirm()
            library.move(book.id, 'reading')
          }}
        />
      )}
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
        <Button label="Guardar copia" variant="tonal" onPress={() => router.push('/transfer')} />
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
  const theme = useTheme()
  const [goal, setGoal] = useGoal(year)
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
        <Text variant="titleMedium" style={styles.flex}>
          Tu {year}
        </Text>
        {goal !== null ? (
          <IconButton icon="flag" accessibilityLabel={`Cambiar la meta de ${year}`} onPress={() => setEditing(true)} />
        ) : null}
      </View>
      {goal !== null && status ? (
        <View style={styles.goal}>
          <Text variant="headlineSmall" emphasized>
            {read} de {plural(goal, 'libro', 'libros')}
          </Text>
          <ProgressBar value={status.ratio} label={`Meta de ${year}: ${read} de ${goal}`} />
          <Text variant="labelLarge" color={theme.primary}>
            {PACE_TEXT[status.pace](status.by)}
          </Text>
        </View>
      ) : null}
      <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
        {goal !== null ? (
          average !== null ? (
            <>Tu media es de {strong(`${String(average).replace('.', ',')} sobre 5`)}. </>
          ) : null
        ) : read === 0 ? (
          <>Aún no has terminado ningún libro este año. </>
        ) : (
          <>
            Has leído {strong(plural(read, 'libro', 'libros'))}
            {average !== null ? <>, con una media de {strong(`${String(average).replace('.', ',')} sobre 5`)}</> : null}.{' '}
          </>
        )}
        {want > 0 ? (
          <>Te {want === 1 ? 'espera' : 'esperan'} {strong(String(want))} en Por leer.</>
        ) : (
          <>Tu lista Por leer está vacía.</>
        )}
      </Text>
      {undated > 0 ? (
        <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
          {undated === 1
            ? '1 libro de Leídos no tiene fecha de fin y no cuenta en ningún año. Pónsela desde su ficha.'
            : `${undated} libros de Leídos no tienen fecha de fin y no cuentan en ningún año. Pónsela desde su ficha.`}
        </Text>
      ) : null}
      {goal === null ? (
        <Button label="Ponerme una meta" variant="tonal" icon="flag" onPress={() => setEditing(true)} style={styles.alignStart} />
      ) : null}
      {editing ? (
        <NumberDialog
          title={`Tu meta para ${year}`}
          supporting="¿Cuántos libros quieres leer este año?"
          initial={goal}
          validate={(value) => (isValidGoal(value) ? null : `Elige entre 1 y ${GOAL_MAX} libros.`)}
          onSubmit={(value) => {
            setGoal(value)
            haptic.confirm()
            setEditing(false)
          }}
          onDismiss={() => setEditing(false)}
          secondary={
            goal !== null
              ? {
                  label: 'Quitar meta',
                  onPress: () => {
                    setGoal(null)
                    setEditing(false)
                  },
                }
              : undefined
          }
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  emptyActions: { alignItems: 'center', gap: spacing.sm },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.xl },
  alignStart: { alignSelf: 'flex-start' },
  section: { gap: spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  feature: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.lg },
  featureMain: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  featureCover: { boxShadow: '0px 6px 16px rgba(0, 26, 65, 0.28)' },
  featureText: { flex: 1, gap: spacing.xs },
  muted: { opacity: 0.8 },
  year: { borderRadius: radius.card, padding: spacing.lg, gap: spacing.sm },
  yearHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginVertical: -spacing.sm },
  goal: { gap: spacing.sm, paddingBottom: spacing.xs },
  reminder: { borderRadius: radius.card, padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  reminderActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  bleed: { marginHorizontal: -spacing.lg },
  carousel: { paddingHorizontal: spacing.lg, gap: spacing.md },
  carouselItem: { width: 104, gap: spacing.sm },
})
