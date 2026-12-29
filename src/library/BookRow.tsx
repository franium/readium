import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { Tick } from '@/ui/Tick'
import { spacing, useTheme } from '@/ui/theme'
import { authorsLine, type Book, type BookInfo } from './book'
import { MasterpieceBadge } from './MasterpieceBadge'
import { isMasterpiece } from './masterpieces'
import { titleInSeries } from './series'

type Props = {
  /** A search result has no series: its title stays whole. */
  book: BookInfo & Pick<Partial<Book>, 'series' | 'rating' | 'masterpiece'>
  /** Extra line under the authors (progress, shelf). */
  meta?: ReactNode
  /** What `meta` says, for screen readers: the row is read as a single label. */
  metaLabel?: string
  trailing?: ReactNode
  /** Lines the title may take; more inside a card, where the row is narrower. */
  titleLines?: number
  onLongPress?: () => void
  /** Set while several books are being chosen: the row ticks itself instead of opening the book. */
  checked?: boolean
  onToggle?: () => void
}

export function BookRow({ book, meta, metaLabel, trailing, titleLines = 2, onLongPress, checked, onToggle }: Props) {
  const theme = useTheme()
  const { coverRef, open } = useOpenBook()
  const choosing = checked !== undefined
  return (
    <View style={styles.row}>
      <PressableScale
        accessibilityRole={choosing ? 'checkbox' : 'button'}
        accessibilityState={choosing ? { checked } : undefined}
        accessibilityLabel={[book.title, authorsLine(book.authors), isMasterpiece(book) ? 'obra maestra' : null, metaLabel].filter(Boolean).join(', ')}
        accessibilityHint={choosing ? undefined : 'Abre el detalle del libro'}
        onPress={choosing ? onToggle : () => open(book)}
        onLongPress={onLongPress}
        pressedScale={0.98}
        rippleColor={theme.ripple}
        style={styles.main}
      >
        <View>
          <Cover ref={coverRef} uri={book.coverUrl} title={book.title} width={56} />
          {isMasterpiece(book) ? <MasterpieceBadge size={24} /> : null}
        </View>
        <View style={styles.text}>
          <Text variant="titleMedium" numberOfLines={titleLines}>
            {titleInSeries(book.title, book.series)}
          </Text>
          <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
            {authorsLine(book.authors)}
            {book.publishedYear ? ` · ${book.publishedYear}` : ''}
          </Text>
          {meta}
        </View>
        {choosing ? <Tick checked={checked} /> : null}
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
    paddingLeft: spacing.gutter,
    paddingRight: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 100,
  },
  text: { flex: 1, gap: 2 },
  trailing: { justifyContent: 'center' },
})
