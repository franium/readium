import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { Icon, type IconName } from '@/ui/Icon'
import { pickDate } from '@/ui/pickDate'
import { PressableScale } from '@/ui/PressableScale'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { formatReadingDate, type Book, type BookInfo } from './book'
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
          <PageProgress book={saved} tone="section" />
          <Button label="Lo terminé" icon="check" size="large" onPress={finishReading} style={styles.finish} />
        </>
      )}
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
  finish: { marginTop: spacing.md },
})
