import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { Icon, type IconName } from '@/ui/Icon'
import { pickDate } from '@/ui/pickDate'
import { PressableScale } from '@/ui/PressableScale'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { formatFinishDate, formatReadingDate, lastStartDate, type Book, type BookInfo } from './book'
import { PageProgress } from './PageProgress'
import { useLibrary } from './LibraryProvider'

/**
 * Start/finish of a reading: one primary action for the next step, and the dates
 * (today by default) editable through the native date dialog.
 */
export function ReadingSection({ info, saved }: { info: BookInfo; saved: Book | undefined }) {
  const library = useLibrary()
  const showSnackbar = useSnackbar()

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

  const finishReading = () => {
    haptic.confirm()
    const before = library.move(info.id, 'read')
    showSnackbar(
      'A Leídos, terminado hoy. ¿Qué te pareció?',
      before ? { label: 'Deshacer', onPress: () => library.restore(before) } : undefined,
    )
  }

  const leave = () => {
    haptic.tick()
    const before = library.move(info.id, 'dropped')
    showSnackbar(
      'A Abandonados. No todos los libros son para todos.',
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

  const history = saved && saved.pastReads.length > 0 ? <PastReads book={saved} /> : null

  if (!saved || saved.shelf === 'want') {
    return (
      <View style={styles.group}>
        {history}
        <Button label="Empezar a leer" icon="auto_stories" size="large" onPress={startReading} />
      </View>
    )
  }

  if (saved.shelf === 'dropped') {
    const when = saved.droppedAt ? ` el ${formatReadingDate(saved.droppedAt)}` : ''
    return (
      <View style={styles.group}>
        {history}
        <Text variant="bodyLarge" style={styles.history}>
          {`Lo dejaste${when}${saved.currentPage ? `, en la página ${saved.currentPage}` : ''}.`}
        </Text>
        <Button label="Retomar la lectura" icon="auto_stories" size="large" onPress={resume} />
      </View>
    )
  }

  return (
    <View style={styles.group}>
      {history}
      <DateRow
        icon="edit_calendar"
        label="Empezado"
        value={saved.startedAt === null ? null : formatReadingDate(saved.startedAt)}
        placeholder="Añadir fecha"
        onPress={() => edit('start')}
      />
      {saved.shelf === 'read' ? (
        <DateRow
          icon="event_available"
          label="Terminado"
          value={formatFinishDate(saved)}
          placeholder="Añadir fecha"
          onPress={() => edit('finish')}
        />
      ) : (
        <>
          <PageProgress book={saved} tone="section" />
          <Button label="Lo terminé" icon="check" size="large" onPress={finishReading} style={styles.finish} />
          <Button label="Dejar de leerlo" variant="text" onPress={leave} style={styles.reread} />
        </>
      )}
      {saved.shelf === 'read' ? (
        <Button label="Releer" icon="auto_stories" variant="text" onPress={startReading} style={styles.reread} />
      ) : null}
    </View>
  )
}

/** Earlier readings of the same book, newest first. */
function PastReads({ book }: { book: Book }) {
  const theme = useTheme()
  const reads = [...book.pastReads].reverse()
  const dates = reads.map(formatFinishDate)
  return (
    <Text variant="bodyMedium" color={theme.onSurfaceVariant} style={styles.history}>
      {dates.length === 1 ? `También lo leíste: terminado ${reads[0]?.finishedYearOnly ? 'en' : 'el'} ${dates[0]}` : `Lecturas anteriores: ${dates.join(' · ')}`}
    </Text>
  )
}

function DateRow({
  icon,
  label,
  value,
  placeholder,
  onPress,
}: {
  icon: IconName
  label: string
  value: string | null
  placeholder: string
  onPress: () => void
}) {
  const theme = useTheme()
  const text = value ?? placeholder
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${text}`}
      accessibilityHint="Abre el calendario para cambiar la fecha"
      onPress={onPress}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={[styles.row, { backgroundColor: theme.surfaceContainer }]}
    >
      <Icon name={icon} color={theme.primary} />
      <Text variant="bodyLarge" numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      {/* The value gives way, never the label: "Empezado" must not break mid-word. */}
      <Text variant="labelLarge" color={value === null ? theme.onSurfaceVariant : theme.primary} style={styles.value}>
        {text}
      </Text>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  group: { gap: 2 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  label: { flexShrink: 0 },
  value: { flex: 1, textAlign: 'right' },
  finish: { marginTop: spacing.md },
  reread: { alignSelf: 'flex-start', marginLeft: -spacing.md, marginTop: spacing.sm },
  history: { paddingBottom: spacing.sm },
})
