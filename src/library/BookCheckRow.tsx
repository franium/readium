import { StyleSheet, View } from 'react-native'
import { Cover } from '@/ui/Cover'
import { Icon } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { RatingStars } from '@/ui/RatingStars'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { authorsLine, type Book } from './book'

type Props = {
  book: Book
  checked: boolean
  onToggle: (id: string) => void
  /** Extra line under the authors, next to the rating. */
  detail?: string
}

/** A book the reader can tick, for screens that act on several books at once. */
export function BookCheckRow({ book, checked, onToggle, detail }: Props) {
  const theme = useTheme()
  const label = [book.title, authorsLine(book.authors), detail, book.rating ? `${book.rating} de 5` : null]
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label.filter(Boolean).join(', ')}
      onPress={() => onToggle(book.id)}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={styles.row}
    >
      <Cover uri={book.coverUrl} title={book.title} width={48} />
      <View style={styles.text}>
        <Text variant="titleMedium" numberOfLines={2}>
          {book.title}
        </Text>
        <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
          {authorsLine(book.authors)}
        </Text>
        {detail || book.rating ? (
          <View style={styles.meta}>
            {detail ? (
              <Text variant="bodySmall" color={theme.onSurfaceVariant}>
                {detail}
              </Text>
            ) : null}
            {book.rating ? <RatingStars value={book.rating} size={14} /> : null}
          </View>
        ) : null}
      </View>
      {checked ? (
        <Icon name="check_circle" size={28} color={theme.primary} filled />
      ) : (
        <View style={[styles.unchecked, { borderColor: theme.outline }]} />
      )}
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: 88,
  },
  text: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  unchecked: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, margin: 2 },
})
