import { Pressable, StyleSheet, View } from 'react-native'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { fontFamily, radius, spacing, useTheme, type TypeRole } from '@/ui/theme'
import { noteTokens, type Card, type CardNote } from './cards'

type NoteTextProps = {
  text: string
  cards: readonly Card[]
  variant?: TypeRole
  color?: string
  /** Cuts a long note near this many characters. */
  limit?: number
  /** Makes each chip a way to its card. What holds the text must then speak for it. */
  onMention?: (card: Card) => void
}

/** A note with each card it mentions on a sand chip. Text cannot hold a rounded chip, so its words are laid out one by one. */
export function NoteText({ text, cards, variant = 'bodyLarge', color, limit, onMention }: NoteTextProps) {
  const theme = useTheme()
  const tokens = noteTokens(text, cards, limit)
  if (!tokens.some((token) => token !== 'line' && token.card)) {
    const short = limit !== undefined && text.length > limit
    return (
      <Text variant={variant} color={color}>
        {short ? tokens.map((token) => (token === 'line' ? '\n' : token.text + (token.space ? ' ' : ''))).join('') : text}
      </Text>
    )
  }
  return (
    <View accessible accessibilityLabel={text} style={styles.words}>
      {tokens.map((token, index) =>
        token === 'line' ? (
          <View key={index} style={styles.line} />
        ) : token.card ? (
          <Pressable
            key={index}
            disabled={!onMention}
            onPress={() => token.card && onMention?.(token.card)}
            hitSlop={spacing.sm}
            android_ripple={{ color: theme.ripple }}
            style={[styles.mention, { backgroundColor: theme.secondaryContainer }, token.space && styles.space]}
          >
            <Text variant={variant} color={theme.onSecondaryContainer} style={styles.name}>
              {token.text}
            </Text>
          </Pressable>
        ) : (
          <Text key={index} variant={variant} color={color} style={token.space && styles.space}>
            {token.text}
          </Text>
        ),
      )}
    </View>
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
        </PressableScale>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  words: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: 2 },
  line: { width: '100%' },
  space: { marginRight: spacing.xs },
  // A pill on one line; a name of several lines keeps its corners clear of the text.
  mention: { borderRadius: radius.md, paddingHorizontal: spacing.sm, overflow: 'hidden' },
  name: { fontFamily: fontFamily.semiBold },
  list: { gap: 2 },
  note: { gap: spacing.xs, padding: spacing.lg, borderRadius: radius.xs, overflow: 'hidden' },
  first: { borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  last: { borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md },
})
