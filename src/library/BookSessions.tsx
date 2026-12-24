import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { NumberDialog } from '@/ui/NumberDialog'
import { PressableScale } from '@/ui/PressableScale'
import { Section } from '@/ui/Section'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { useNow } from '@/ui/useNow'
import { SESSION_MAX_MINUTES, type Book, type ReadingSession } from './book'
import { useLibrary } from './LibraryProvider'
import { sessionLabel, sessionsTotal } from './session'

const SHOWN = 5

/** The sittings timed with this book, the latest first; tap one to correct or delete it. Nothing until the first one. */
export function SessionsSection({ book }: { book: Book }) {
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const now = useNow()
  const [all, setAll] = useState(false)
  const [editing, setEditing] = useState<ReadingSession | null>(null)
  const sessions = [...(book.sessions ?? [])].sort((a, b) => b.at - a.at)
  if (sessions.length === 0) return null

  const remove = ({ at }: ReadingSession) => {
    setEditing(null)
    const before = library.removeSession(book.id, at)
    showSnackbar('Sesión eliminada', before && { label: 'Deshacer', onPress: () => library.restore(before) })
  }

  return (
    <>
      <Section title="Sesiones">
        <Text variant="bodyMedium" color={theme.onSurfaceVariant} style={styles.total}>
          {sessionsTotal(sessions)}
        </Text>
        <View style={styles.list}>
          {(all ? sessions : sessions.slice(0, SHOWN)).map((session) => (
            <PressableScale
              key={session.at}
              accessibilityRole="button"
              accessibilityHint="Corrige los minutos o borra la sesión"
              onPress={() => setEditing(session)}
              pressedScale={0.98}
              rippleColor={theme.ripple}
              style={[styles.row, { backgroundColor: theme.surfaceContainerLowest }]}
            >
              <Text variant="bodyMedium" style={styles.label}>
                {sessionLabel(session, now)}
              </Text>
              <Icon name="edit" size={18} />
            </PressableScale>
          ))}
        </View>
        {!all && sessions.length > SHOWN ? <Button label={`Ver las ${sessions.length}`} variant="text" onPress={() => setAll(true)} style={styles.more} /> : null}
      </Section>
      {editing ? (
        <NumberDialog
          title="¿Cuántos minutos leíste?"
          supporting="La página en la que vas no cambia."
          initial={editing.minutes}
          validate={(minutes) => (minutes < 1 || minutes > SESSION_MAX_MINUTES ? `Escribe entre 1 y ${SESSION_MAX_MINUTES} minutos.` : null)}
          onSubmit={(minutes) => {
            library.setSessionMinutes(book.id, editing.at, minutes)
            haptic.confirm()
            setEditing(null)
          }}
          onDismiss={() => setEditing(null)}
          secondary={{ label: 'Borrar', onPress: () => remove(editing) }}
        />
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  total: { paddingBottom: spacing.sm },
  list: { gap: spacing.sm },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.md, overflow: 'hidden' },
  label: { flex: 1 },
  more: { alignSelf: 'flex-start', marginLeft: -spacing.md },
})
