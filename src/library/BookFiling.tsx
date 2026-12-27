import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { SeriesSection, TopicsSection } from './BookClassification'
import { CollectionsSection } from './BookCollections'
import { CopySection } from './BookCopy'
import { filingSummary } from './filing'
import { useCollectionList } from './LibraryProvider'

/** How the book is filed: one line that says it, and the parts to change it once opened. Set once, so it starts folded. */
export function FilingSection({ book }: { book: Book }) {
  const theme = useTheme()
  const collections = useCollectionList()
  const [open, setOpen] = useState(false)
  const inside = collections.filter(({ bookIds }) => bookIds.includes(book.id)).map(({ name }) => name)
  // Waiting on Por leer there is little to say about the copy, unless it is lent.
  const copy = book.shelf !== 'want' || book.lentTo !== undefined
  const detail = filingSummary(book, inside) ?? (copy ? 'Serie, temas, colecciones y ejemplar' : 'Serie, temas y colecciones')
  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Organización, ${detail}`}
        onPress={() => {
          haptic.tick()
          setOpen(!open)
        }}
        pressedScale={0.98}
        rippleColor={theme.ripple}
        style={[styles.card, { backgroundColor: theme.surfaceContainerLow }]}
      >
        <View style={styles.text}>
          <Text variant="titleMedium">Organización</Text>
          <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
            {detail}
          </Text>
        </View>
        <Icon name="keyboard_arrow_down" style={open && styles.up} />
      </PressableScale>
      {open ? (
        <>
          <SeriesSection book={book} />
          <TopicsSection book={book} />
          <CollectionsSection bookId={book.id} />
          {copy ? <CopySection book={book} /> : null}
        </>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 72, padding: spacing.lg, borderRadius: radius.card, overflow: 'hidden' },
  text: { flex: 1, gap: 2 },
  up: { transform: [{ rotate: '180deg' }] },
})
