import { StyleSheet, useWindowDimensions, View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { Cover } from '@/ui/Cover'
import { haptic } from '@/ui/haptics'
import { ReorderList } from '@/ui/ReorderList'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { useLibrary } from './LibraryProvider'
import { volumeLabel } from './series'

const ROW_HEIGHT = 88
/** The snackbar with Deshacer must not sit on the last row. */
const SNACKBAR_ROOM = 96

/** The books of a series as a list to drag into order; their numbers follow. */
export function SeriesOrder({ books, scrollY }: { books: readonly Book[]; scrollY: SharedValue<number> }) {
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const rowHeight = Math.round(ROW_HEIGHT * Math.max(1, useWindowDimensions().fontScale))

  const reorder = (ids: string[]) => {
    const before = library.reorderSeries(ids)
    if (before.length === 0) return
    haptic.confirm()
    showSnackbar('Orden cambiado', { label: 'Deshacer', onPress: () => library.restoreMany(before) })
  }

  return (
    <ReorderList
      key={rowHeight}
      items={books}
      rowHeight={rowHeight}
      labelOf={(book) => book.title}
      onReorder={reorder}
      scrollY={scrollY}
      paddingBottom={SNACKBAR_ROOM}
      renderItem={(book) => (
        <View style={styles.book}>
          <Cover uri={book.coverUrl} title={book.title} width={48} />
          <View style={styles.text}>
            <Text variant="titleMedium" numberOfLines={2}>
              {book.title}
            </Text>
            <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
              {(book.series && volumeLabel(book.series)) ?? 'Sin número'}
            </Text>
          </View>
        </View>
      )}
    />
  )
}

const styles = StyleSheet.create({
  book: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingLeft: spacing.gutter },
  text: { flex: 1, gap: 2 },
})
