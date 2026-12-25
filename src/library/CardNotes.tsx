import { StyleSheet, View } from 'react-native'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { fontFamily, radius, spacing, useTheme, type TypeRole } from '@/ui/theme'
import { mentionParts, type Card, type CardNote } from './cards'

/** A note with the cards it mentions in the leading colour. */
export function NoteText({ text, cards, variant = 'bodyLarge', color, lines }: { text: string; cards: readonly Card[]; variant?: TypeRole; color?: string; lines?: number }) {
  const theme = useTheme()
  return (
    <Text variant={variant} color={color} numberOfLines={lines}>
      {mentionParts(text, cards).map((part, index) =>
        part.card ? (
          <Text key={index} variant={variant} color={theme.primary} style={styles.mention}>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Text>
  )
}

/** Notes as a grouped list; tap one to change it. */
export function NoteList({ notes, cards, onOpen }: { notes: readonly CardNote[]; cards: readonly Card[]; onOpen: (note: CardNote) => void }) {
  const theme = useTheme()
  return (
    <View style={styles.list}>
      {notes.map((note, index) => (
        <PressableScale
          key={note.id}
          accessibilityRole="button"
          accessibilityHint="Abre la nota para cambiarla"
          onPress={() => onOpen(note)}
          pressedScale={0.98}
          rippleColor={theme.ripple}
          style={[styles.note, { backgroundColor: theme.surfaceContainerLowest }, index === 0 && styles.first, index === notes.length - 1 && styles.last]}
        >
          <NoteText text={note.text} cards={cards} />
          {note.page !== null ? (
            <Text variant="figure" color={theme.onSurfaceVariant}>
              Pág. {note.page}
            </Text>
          ) : null}
        </PressableScale>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  mention: { fontFamily: fontFamily.semiBold },
  list: { gap: 2 },
  note: { gap: spacing.xs, padding: spacing.lg, borderRadius: radius.xs, overflow: 'hidden' },
  first: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  last: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
})
