import type { ReactElement } from 'react'
import { StyleSheet, useWindowDimensions } from 'react-native'
import Animated, { type ScrollHandlerProcessed } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { PressableScale } from '@/ui/PressableScale'
import { RatingStars } from '@/ui/RatingStars'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'

/** Covers per row on a phone; wider screens fit more of about the same size. */
const MIN_COLUMNS = 3
const COVER_TARGET = 128

type Props = {
  books: Book[]
  header?: ReactElement
  empty?: ReactElement
  /** A line under each cover, such as the volume number. */
  caption?: (book: Book) => string | null
  onScroll: ScrollHandlerProcessed<Record<string, unknown>>
}

/** Books told by their covers. */
export function BookGrid({ books, header, empty, caption, onScroll }: Props) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const columns = Math.max(MIN_COLUMNS, Math.floor((width - spacing.lg * 2) / COVER_TARGET))
  const coverWidth = Math.floor((width - spacing.lg * 2 - spacing.md * (columns - 1)) / columns)
  return (
    <Animated.FlatList
      key={columns}
      data={books}
      numColumns={columns}
      keyExtractor={(book) => book.id}
      onScroll={onScroll}
      scrollEventThrottle={16}
      columnWrapperStyle={styles.columns}
      contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + spacing.xxl }]}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      renderItem={({ item }) => <GridItem book={item} width={coverWidth} caption={caption?.(item) ?? null} />}
    />
  )
}

function GridItem({ book, width, caption }: { book: Book; width: number; caption: string | null }) {
  const theme = useTheme()
  const { coverRef, open } = useOpenBook()
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[book.title, caption, book.rating ? `${book.rating} de 5` : null].filter(Boolean).join(', ')}
      onPress={() => open(book)}
      style={[styles.item, { width }]}
    >
      <Cover ref={coverRef} uri={book.coverUrl} title={book.title} width={width} />
      {caption ? (
        <Text variant="labelMedium" color={theme.onSurfaceVariant}>
          {caption}
        </Text>
      ) : null}
      {book.rating ? <RatingStars value={book.rating} size={14} /> : null}
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  grid: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  columns: { gap: spacing.md },
  item: { gap: spacing.sm },
})
