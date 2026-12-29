import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { Tick } from '@/ui/Tick'
import { authorsLine, largeCoverUrl, type Book } from './book'
import { MasterpieceBadge } from './MasterpieceBadge'
import { isMasterpiece } from './masterpieces'
import { titleInSeries } from './series'

/** Covers per row on a phone; wider screens fit more of about the same size. */
const MIN_COLUMNS = 3
const COVER_TARGET = 128

/** How many covers fit across the window, and how wide each one is. */
export function useGridColumns(): { columns: number; coverWidth: number } {
  const { width } = useWindowDimensions()
  const columns = Math.max(MIN_COLUMNS, Math.floor((width - spacing.gutter * 2) / COVER_TARGET))
  return { columns, coverWidth: Math.floor((width - spacing.gutter * 2 - spacing.md * (columns - 1)) / columns) }
}

type GridItemProps = {
  book: Book
  width: number
  /** Title, in up to two lines, and author under the cover; or the title alone. */
  byline?: boolean | 'title'
  onLongPress?: () => void
  /** Set while several books are being chosen: the cover ticks itself instead of opening the book. */
  checked?: boolean
  onToggle?: () => void
}

export function GridItem({ book, width, byline = false, onLongPress, checked, onToggle }: GridItemProps) {
  const theme = useTheme()
  const { coverRef, open } = useOpenBook()
  const choosing = checked !== undefined
  return (
    <PressableScale
      accessibilityRole={choosing ? 'checkbox' : 'button'}
      accessibilityState={choosing ? { checked } : undefined}
      accessibilityLabel={[book.title, byline === true ? authorsLine(book.authors) : null, isMasterpiece(book) ? 'obra maestra' : null].filter(Boolean).join(', ')}
      onPress={choosing ? onToggle : () => open(book)}
      onLongPress={onLongPress}
      style={[styles.item, { width }]}
    >
      <View>
        <Cover ref={coverRef} uri={largeCoverUrl(book.coverUrl)} fallbackUri={book.coverUrl} title={book.title} width={width} />
        {isMasterpiece(book) ? <MasterpieceBadge size={28} /> : null}
        {checked ? <View style={[styles.chosen, { borderColor: theme.primary }]} /> : null}
        {choosing ? (
          <View style={[styles.tick, { backgroundColor: theme.surface }]}>
            <Tick checked={checked} />
          </View>
        ) : null}
      </View>
      {byline ? (
        <View>
          <Text variant="labelLarge" numberOfLines={2}>
            {titleInSeries(book.title, book.series)}
          </Text>
          {byline === true ? (
            <Text variant="bodySmall" color={theme.onSurfaceVariant} numberOfLines={1}>
              {authorsLine(book.authors)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  columns: { gap: spacing.md },
  item: { gap: spacing.sm },
  chosen: { ...StyleSheet.absoluteFill, borderWidth: 3, borderRadius: radius.sm },
  // On its own disc: it has to read on any cover.
  tick: { position: 'absolute', top: spacing.xs, right: spacing.xs, padding: 2, borderRadius: radius.full },
})

/** The gap between covers of a row, for lists that lay out their own grid. */
export const gridRow = styles.columns
