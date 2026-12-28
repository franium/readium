import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { pickDate } from '@/ui/pickDate'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { Section } from '@/ui/Section'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { useNow } from '@/ui/useNow'
import { formatFinishDate, formatReadingDate, lastStartDate, pageCounter, readingProgress, type Book, type BookInfo } from './book'
import { useFinishBook } from './FinishCelebration'
import { readingDays } from './finish'
import { forecastLine } from './pace'
import { PageSheet } from './PageProgress'
import { useLibrary } from './LibraryProvider'
import { SessionTime, useReadingClock } from './ReadingClock'
import { paceLine } from './session'

/**
 * The reading card: how far the book is, one primary action for the next step, and the dates
 * (today by default) editable through the native date dialog.
 */
export function ReadingSection({
  info,
  saved,
  noting = false,
  onNoted,
}: {
  info: BookInfo
  saved: Book | undefined
  /** Opens straight on the page sheet, for the widget. */
  noting?: boolean
  onNoted?: () => void
}) {
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const finishBook = useFinishBook()
  const [editingPage, setEditingPage] = useState(noting)
  const now = useNow()
  const { session, start: startClock } = useReadingClock(saved)

  const startReading = () => {
    haptic.confirm()
    let before: Book | undefined
    if (saved) before = library.move(info.id, 'reading')
    else library.add(info, 'reading')
    const text =
      saved?.shelf === 'read'
        ? 'Relectura empezada hoy. La lectura anterior queda en el historial.'
        : 'A Leyendo, empezado hoy. Toca la fecha para cambiarla.'
    showSnackbar(text, before ? { label: 'Deshacer', onPress: () => library.restore(before) } : undefined)
  }

  const leave = () => {
    haptic.tick()
    const before = library.move(info.id, 'dropped')
    showSnackbar(
      'A Dejados. No todos los libros son para todos.',
      before ? { label: 'Deshacer', onPress: () => library.restore(before) } : undefined,
    )
  }

  const resume = () => {
    haptic.confirm()
    library.move(info.id, 'reading')
  }

  const edit = async (which: 'start' | 'finish') => {
    if (!saved) return
    const now = Date.now()
    const date = await pickDate(
      which === 'start'
        ? {
            title: 'Empezaste a leerlo el',
            value: saved.startedAt ?? saved.finishedAt ?? now,
            maximum: lastStartDate(saved, now),
          }
        : {
            title: 'Lo terminaste el',
            value: saved.finishedAt ?? now,
            minimum: saved.startedAt ?? undefined,
            maximum: now,
          },
    )
    if (date === null) return
    try {
      if (which === 'start') library.setStartedAt(info.id, date)
      else library.setFinishedAt(info.id, date)
      haptic.tick()
    } catch {
      showSnackbar(
        which === 'start'
          ? 'La fecha de inicio no puede ser posterior al final.'
          : 'La fecha de fin no puede ser anterior al inicio.',
      )
    }
  }

  const history = saved && saved.pastReads.length > 0 ? <PastReads book={saved} color={theme.onPrimaryContainer} /> : null

  if (!saved || saved.shelf === 'want') {
    return (
      <ReadingCard book={saved}>
        {history}
        <Button label="Empezar a leer" icon="menu_book" onPress={startReading} />
        {saved ? (
          <Button
            label={saved.nextUp !== undefined ? 'Es tu próxima lectura' : 'Leerlo a continuación'}
            accessibilityHint={saved.nextUp !== undefined ? 'Deja de ser tu próxima lectura' : 'Aparecerá en Inicio como tu próxima lectura'}
            variant="text"
            icon={saved.nextUp !== undefined ? 'check' : 'flag'}
            onPress={() => {
              haptic.tick()
              library.setNextUp(info.id, saved.nextUp === undefined)
            }}
            style={{ backgroundColor: theme.inset }}
          />
        ) : null}
      </ReadingCard>
    )
  }

  if (saved.shelf === 'dropped') {
    const when = saved.droppedAt ? ` el ${formatReadingDate(saved.droppedAt)}` : ''
    return (
      <ReadingCard book={saved}>
        {history}
        <Text variant="bodyLarge" color={theme.onPrimaryContainer} style={styles.history}>
          {`Lo dejaste${when}${saved.currentPage ? `, en la página ${saved.currentPage}` : ''}.`}
        </Text>
        <Button label="Retomar la lectura" icon="menu_book" onPress={resume} />
      </ReadingCard>
    )
  }

  if (saved.shelf === 'read') {
    // Done with: the rating leads the page, and this only keeps when it was. All of it is read, so no bar either.
    const days = saved.startedAt !== null && saved.finishedAt !== null && !saved.finishedYearOnly ? readingDays(saved.startedAt, saved.finishedAt) : null
    return (
      <Section
        title="Lectura"
        trailing={
          days === null ? null : (
            <Text variant="figure" color={theme.onSurfaceVariant}>
              {days === 1 ? 'En un día' : `En ${days} días`}
            </Text>
          )
        }
      >
        <View style={styles.group}>
          <View style={styles.pair}>
            <DateTile label="Empezado" value={saved.startedAt === null ? null : formatReadingDate(saved.startedAt)} onPress={() => edit('start')} />
            <DateTile label="Terminado" value={formatFinishDate(saved)} onPress={() => edit('finish')} />
          </View>
          {saved.pastReads.length > 0 ? <PastReads book={saved} color={theme.onSurfaceVariant} /> : null}
          <Button label="Releer este libro" icon="replay" variant="text" onPress={startReading} />
        </View>
      </Section>
    )
  }

  const started = saved.startedAt === null ? null : formatReadingDate(saved.startedAt)
  const forecast = [forecastLine(saved, now), paceLine(saved)].filter(Boolean).join(' ')
  return (
    <View>
      <ReadingCard book={saved}>
        {forecast ? (
          <Text variant="bodyMedium" color={theme.onPrimaryContainer} style={styles.history}>
            {forecast}
          </Text>
        ) : null}
        {session ? <SessionTime session={session} /> : null}
        <View style={styles.pair}>
          <Button label={session ? 'Terminar sesión' : 'Anotar página'} onPress={() => setEditingPage(true)} style={styles.action} />
          <Button label="Lo terminé" variant="tonal" onPress={() => finishBook(info.id)} style={styles.action} />
        </View>
        {startClock ? (
          <Button label="Empezar una sesión" accessibilityHint="Cuenta el tiempo que lees" variant="text" icon="timer" onPress={startClock} style={{ backgroundColor: theme.inset }} />
        ) : null}
        {/* Less used than the steps above, so they stay quiet at the foot. */}
        <View style={styles.foot}>
          <FootLink
            label={started ? `Empezado el ${started}` : 'Añadir fecha de inicio'}
            hint="Abre el calendario para cambiar la fecha"
            onPress={() => edit('start')}
          />
          <FootLink label="Dejar de leerlo" onPress={leave} />
        </View>
      </ReadingCard>
      {editingPage ? (
        <PageSheet
          book={saved}
          session={session}
          onClose={() => {
            setEditingPage(false)
            onNoted?.()
          }}
        />
      ) : null}
    </View>
  )
}

/** The sage card; with a book, the page it is on next to the title and as a bar. */
function ReadingCard({ book, children }: { book: Book | undefined; children: ReactNode }) {
  const theme = useTheme()
  // A book not started has no progress to show; its pages are said under the title.
  const counter = book && (book.shelf !== 'want' || book.currentPage) ? pageCounter(book) : null
  return (
    <Section
      title="Lectura"
      highlighted
      trailing={
        counter ? (
          <Text variant="figure" color={theme.onPrimaryContainer}>
            {counter}
          </Text>
        ) : null
      }
    >
      {counter && book?.pageCount ? (
        <ProgressBar value={readingProgress(book) ?? 0} label={counter} trackColor={theme.inset} stop={false} height={16} style={styles.progress} />
      ) : null}
      <View style={styles.group}>{children}</View>
    </Section>
  )
}

function FootLink({ label, hint, onPress }: { label: string; hint?: string; onPress: () => void }) {
  const theme = useTheme()
  return (
    <PressableScale accessibilityRole="button" accessibilityHint={hint} onPress={onPress} haptic rippleColor={theme.ripple} style={styles.footLink}>
      <Text variant="labelMedium" color={theme.primary}>
        {label}
      </Text>
    </PressableScale>
  )
}

/** Earlier readings of the same book, newest first. */
function PastReads({ book, color }: { book: Book; color: string }) {
  const reads = [...book.pastReads].reverse()
  const dates = reads.map(formatFinishDate)
  return (
    <Text variant="bodyMedium" color={color} style={styles.history}>
      {dates.length === 1 ? `También lo leíste: terminado ${reads[0]?.finishedYearOnly ? 'en' : 'el'} ${dates[0]}` : `Lecturas anteriores: ${dates.join(' · ')}`}
    </Text>
  )
}

function DateTile({ label, value, onPress }: { label: string; value: string | null; onPress: () => void }) {
  const theme = useTheme()
  const text = value ?? 'Añadir fecha'
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${text}`}
      accessibilityHint="Abre el calendario para cambiar la fecha"
      onPress={onPress}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={[styles.tile, { backgroundColor: theme.surfaceContainerLowest }]}
    >
      <View style={styles.tileText}>
        <Text variant="bodySmall" color={theme.onSurfaceVariant}>
          {label}
        </Text>
        <Text variant="labelLarge" color={value === null ? theme.primary : theme.onSurface}>
          {text}
        </Text>
      </View>
      <Icon name="edit" size={18} />
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  // Side by side while both fit; one under the other with large text.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1, flexBasis: 130, paddingHorizontal: spacing.md },
  tile: {
    flexGrow: 1,
    flexBasis: 130,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  tileText: { flex: 1 },
  // The last links have their own room: the card's padding would leave them too far from its edge.
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginHorizontal: -spacing.sm, marginBottom: -spacing.md },
  footLink: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.md, overflow: 'hidden' },
  progress: { marginBottom: spacing.sm },
  history: { paddingBottom: spacing.xs },
})
