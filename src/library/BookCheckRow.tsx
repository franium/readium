import { StyleSheet, View } from 'react-native'
import { Cover } from '@/ui/Cover'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { Tick } from '@/ui/Tick'
import { authorsLine, type Book } from './book'

type Props = {
  book: Book
  checked: boolean
  onToggle: (id: string) => void
  /** Extra line under the authors. */
  detail?: string
}

/** A book the reader can tick, for screens that act on several books at once. */
export function BookCheckRow({ book, checked, onToggle, detail }: Props) {
  const theme = useTheme()
  const label = [book.title, authorsLine(book.authors), detail]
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
        {detail ? (
          <Text variant="bodySmall" color={theme.onSurfaceVariant}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Tick checked={checked} />
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
    minHeight: 88,
  },
  text: { flex: 1, gap: 2 },
})
