import type { ReactElement } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { type ScrollHandlerProcessed } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { PressableScale } from '@/ui/PressableScale'
import { ratingText } from '@/ui/rating'
import { RatingStars } from '@/ui/RatingStars'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { Tick } from '@/ui/Tick'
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

/** How many covers fit across the window, and how wide each one is. */
export function useGridColumns(): { columns: number; coverWidth: number } {
  const { width } = useWindowDimensions()
  const columns = Math.max(MIN_COLUMNS, Math.floor((width - spacing.lg * 2) / COVER_TARGET))
  return { columns, coverWidth: Math.floor((width - spacing.lg * 2 - spacing.md * (columns - 1)) / columns) }
}

/** Books told by their covers. */
export function BookGrid({ books, header, empty, caption, onScroll }: Props) {
  const insets = useSafeAreaInsets()
  const { columns, coverWidth } = useGridColumns()
  return (
    <Animated.FlatList
      key={columns}
      data={books}
      numColumns={columns}
      keyExtractor={(book) => book.id}
      onScroll={onScroll}
      scrollEventThrottle={16}
      columnWrapperStyle={gridRow}
      contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + spacing.xxl }]}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      renderItem={({ item }) => <GridItem book={item} width={coverWidth} caption={caption?.(item)} />}
    />
  )
}

type GridItemProps = {
  book: Book
  width: number
  caption?: string | null
  onLongPress?: () => void
  /** Set while several books are being chosen: the cover ticks itself instead of opening the book. */
  checked?: boolean
  onToggle?: () => void
}

export function GridItem({ book, width, caption, onLongPress, checked, onToggle }: GridItemProps) {
  const theme = useTheme()
  const { coverRef, open } = useOpenBook()
  const choosing = checked !== undefined
  return (
    <PressableScale
      accessibilityRole={choosing ? 'checkbox' : 'button'}
      accessibilityState={choosing ? { checked } : undefined}
      accessibilityLabel={[book.title, caption, book.rating ? ratingText(book.rating) : null].filter(Boolean).join(', ')}
      onPress={choosing ? onToggle : () => open(book)}
      onLongPress={onLongPress}
      style={[styles.item, { width }]}
    >
      <View>
        <Cover ref={coverRef} uri={book.coverUrl} title={book.title} width={width} />
        {checked ? <View style={[styles.chosen, { borderColor: theme.primary }]} /> : null}
        {choosing ? (
          <View style={[styles.tick, { backgroundColor: theme.surface }]}>
            <Tick checked={checked} />
          </View>
        ) : null}
      </View>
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
  chosen: { ...StyleSheet.absoluteFill, borderWidth: 3, borderRadius: radius.sm },
  // On its own disc: it has to read on any cover.
  tick: { position: 'absolute', top: spacing.xs, right: spacing.xs, padding: 2, borderRadius: radius.full },
})

/** The gap between covers of a row, for lists that lay out their own grid. */
export const gridRow = styles.columns
