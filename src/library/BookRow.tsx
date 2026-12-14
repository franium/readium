import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { authorsLine, type BookInfo } from './book'

type Props = {
  book: BookInfo
  /** Extra line under the authors (rating, shelf). */
  meta?: ReactNode
  trailing?: ReactNode
}

export function BookRow({ book, meta, trailing }: Props) {
  const theme = useTheme()
  const { coverRef, open } = useOpenBook()
  return (
    <View style={styles.row}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${book.title}, ${authorsLine(book.authors)}`}
        accessibilityHint="Abre el detalle del libro"
        onPress={() => open(book)}
        pressedScale={0.98}
        rippleColor={theme.ripple}
        style={styles.main}
      >
        <Cover ref={coverRef} uri={book.coverUrl} title={book.title} width={56} />
        <View style={styles.text}>
          <Text variant="titleMedium" numberOfLines={2}>
            {book.title}
          </Text>
          <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
            {authorsLine(book.authors)}
            {book.publishedYear ? ` · ${book.publishedYear}` : ''}
          </Text>
          {meta}
        </View>
      </PressableScale>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.sm },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: 100,
  },
  text: { flex: 1, gap: 2 },
  trailing: { justifyContent: 'center' },
})
