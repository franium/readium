import { StyleSheet, View } from 'react-native'
import { Cover } from '@/ui/Cover'
import { Icon, type IconName } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'

type Props = {
  name: string
  detail: string
  /** Up to three show, the first one on top. */
  covers: readonly Book[]
  icon: IconName
  onPress: () => void
}

/** A named group of books in a list: a collection or a series. */
export function BookGroupRow({ name, detail, covers, icon, onPress }: Props) {
  const theme = useTheme()
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${detail}`}
      onPress={onPress}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={styles.row}
    >
      <Covers books={covers.slice(0, 3)} icon={icon} />
      <View style={styles.flex}>
        <Text variant="titleLarge" numberOfLines={2}>
          {name}
        </Text>
        <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
          {detail}
        </Text>
      </View>
      <Icon name="chevron_right" />
    </PressableScale>
  )
}

const COVER = 56
const STEP = 20

/** Covers stacked like books on a table. */
function Covers({ books, icon }: { books: readonly Book[]; icon: IconName }) {
  const theme = useTheme()
  return (
    <View style={styles.covers} importantForAccessibility="no-hide-descendants">
      {books.length === 0 ? (
        <View style={[styles.noCover, { backgroundColor: theme.surfaceContainer }]}>
          <Icon name={icon} />
        </View>
      ) : (
        books.map((book, index) => (
          <Cover
            key={book.id}
            uri={book.coverUrl}
            title={book.title}
            width={COVER}
            style={[styles.cover, { left: index * STEP, zIndex: books.length - index, borderColor: theme.surface }]}
          />
        ))
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  covers: { width: COVER + STEP * 2, height: COVER * 1.5 },
  cover: { position: 'absolute', top: 0, borderWidth: 2 },
  noCover: { width: COVER, height: COVER * 1.5, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
})
