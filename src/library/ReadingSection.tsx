import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { Icon, type IconName } from '@/ui/Icon'
import { NumberDialog } from '@/ui/NumberDialog'
import { pickDate } from '@/ui/pickDate'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { formatReadingDate, readingProgress, type Book, type BookInfo } from './book'
import { useLibrary } from './LibraryProvider'

/**
 * Start/finish of a reading: one primary action for the next step, and the dates
 * (today by default) editable through the native date dialog.
 */
export function ReadingSection({ info, saved }: { info: BookInfo; saved: Book | undefined }) {
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const [editingPage, setEditingPage] = useState(false)

  const startReading = () => {
    haptic.confirm()
    if (saved) library.move(info.id, 'reading')
    else library.add(info, 'reading')
    showSnackbar('A Leyendo, empezado hoy. Toca la fecha para cambiarla.')
  }

  const finishReading = () => {
    haptic.confirm()
    library.move(info.id, 'read')
    showSnackbar('A Leídos, terminado hoy. ¿Qué te pareció?')
  }

  const edit = async (which: 'start' | 'finish') => {
    if (!saved) return
    const now = Date.now()
    const date = await pickDate(
      which === 'start'
        ? {
            title: 'Empezaste a leerlo el',
            value: saved.startedAt ?? saved.finishedAt ?? now,
            maximum: saved.finishedAt ?? now,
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

  if (!saved || saved.shelf === 'want') {
    return <Button label="Empezar a leer" icon="auto_stories" size="large" onPress={startReading} />
  }

  return (
    <View style={styles.group}>
      <DateRow
        icon="edit_calendar"
        label="Empezado"
        value={saved.startedAt}
        placeholder="Añadir fecha de inicio"
        onPress={() => edit('start')}
      />
      {saved.shelf === 'read' ? (
        <DateRow
          icon="event_available"
          label="Terminado"
          value={saved.finishedAt}
          placeholder="Añadir fecha de fin"
          onPress={() => edit('finish')}
        />
      ) : (
        <>
          <PageRow book={saved} onPress={() => setEditingPage(true)} />
          <Button label="Lo terminé" icon="check" size="large" onPress={finishReading} style={styles.finish} />
        </>
      )}
      {editingPage ? (
        <PageDialog book={saved} onClose={() => setEditingPage(false)} />
      ) : null}
    </View>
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
  value: number | null
  placeholder: string
  onPress: () => void
}) {
  const theme = useTheme()
  const text = value === null ? placeholder : formatReadingDate(value)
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
      <Text variant="bodyLarge" style={styles.label}>
        {label}
      </Text>
      <Text variant="labelLarge" color={value === null ? theme.onSurfaceVariant : theme.primary}>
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
  label: { flex: 1 },
  pageRow: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center', paddingVertical: spacing.md, gap: spacing.md },
  pageLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  pageDetail: { gap: spacing.sm, paddingLeft: 24 + spacing.lg },
  finish: { marginTop: spacing.md },
})

export function pageLabel(book: Pick<Book, 'currentPage' | 'pageCount'>): string {
  if (book.currentPage === null) return 'Anotar página'
  return book.pageCount ? `Página ${book.currentPage} de ${book.pageCount}` : `Página ${book.currentPage}`
}

function PageRow({ book, onPress }: { book: Book; onPress: () => void }) {
  const theme = useTheme()
  const progress = readingProgress(book)
  const text = pageLabel(book)
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={progress === null ? text : `${text}, ${Math.round(progress * 100)} %`}
      accessibilityHint="Cambia la página por la que vas"
      onPress={onPress}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={[styles.row, styles.pageRow, { backgroundColor: theme.surfaceContainer }]}
    >
      <View style={styles.pageLine}>
        <Icon name="menu_book" color={theme.primary} />
        <Text variant="bodyLarge" style={styles.label}>
          Progreso
        </Text>
        <Text variant="labelLarge" color={book.currentPage === null ? theme.onSurfaceVariant : theme.primary}>
          {progress === null ? text : `${Math.round(progress * 100)} %`}
        </Text>
      </View>
      {progress !== null ? (
        <View style={styles.pageDetail}>
          <ProgressBar value={progress} label={text} />
          <Text variant="bodySmall" color={theme.onSurfaceVariant}>
            {text}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  )
}

/** Asks for the page reached in a book being read. */
export function PageDialog({ book, onClose }: { book: Book; onClose: () => void }) {
  const library = useLibrary()
  const pages = book.pageCount ? `El libro tiene ${book.pageCount} páginas.` : undefined
  return (
    <NumberDialog
      title="¿Por qué página vas?"
      supporting={pages}
      initial={book.currentPage}
      validate={(page) => (book.pageCount !== null && page > book.pageCount ? pages ?? null : null)}
      onSubmit={(page) => {
        library.setCurrentPage(book.id, page)
        haptic.tick()
        onClose()
      }}
      onDismiss={onClose}
    />
  )
}
