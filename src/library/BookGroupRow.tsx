import { StyleSheet, View } from 'react-native'
import { Cover } from '@/ui/Cover'
import { Icon, type IconName } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'

type Props = {
  name: string
  detail: string
  /** Up to three show, the first one on top. */
  covers: readonly Book[]
  icon: IconName
  /** How many of its books are read. */
  progress?: { read: number; total: number }
  onPress: () => void
}

/** The card of a named group of books in a list: a collection or a series. */
export function BookGroupRow({ name, detail, covers, icon, progress, onPress }: Props) {
  const theme = useTheme()
  const read = progress && progress.total > 0 ? `${progress.read} de ${progress.total} leídos` : null
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[name, detail, read].filter(Boolean).join(', ')}
      onPress={onPress}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={[styles.card, { backgroundColor: theme.surfaceContainerLow }]}
    >
      <Covers books={covers.slice(0, 3)} icon={icon} />
      <View style={styles.text}>
        <Text variant="titleLarge" numberOfLines={2}>
          {name}
        </Text>
        <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={2}>
          {detail}
        </Text>
        {progress && read ? (
          <View style={styles.progress}>
            <ProgressBar value={progress.read / progress.total} label={read} height={6} style={styles.bar} />
            <Text variant="figure" color={theme.onSurfaceVariant}>
              {`${progress.read}/${progress.total}`}
            </Text>
          </View>
        ) : null}
      </View>
      <Icon name="chevron_right" />
    </PressableScale>
  )
}

const COVER = 52
const STEP = 16

/** Covers stacked like books on a table. */
function Covers({ books, icon }: { books: readonly Book[]; icon: IconName }) {
  const theme = useTheme()
  return (
    <View style={styles.covers} importantForAccessibility="no-hide-descendants">
      {books.length === 0 ? (
        <View style={[styles.noCover, { backgroundColor: theme.surfaceContainerHigh }]}>
          <Icon name={icon} />
        </View>
      ) : (
        books.map((book, index) => (
          <Cover
            key={book.id}
            uri={book.coverUrl}
            title={book.title}
            width={COVER}
            // The card's own colour parts each spine from the next.
            style={[styles.cover, { left: index * STEP, zIndex: books.length - index, borderColor: theme.surfaceContainerLow }]}
          />
        ))
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.gutter,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  text: { flex: 1, gap: 2 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  bar: { flex: 1 },
  covers: { width: COVER + STEP * 2, height: COVER * 1.5 },
  cover: { position: 'absolute', top: 0, borderWidth: 2 },
  noCover: { width: COVER, height: COVER * 1.5, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
})
