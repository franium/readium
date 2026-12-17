import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { FilterChip } from '@/ui/FilterChip'
import { spacing } from '@/ui/theme'
import { CollectionNameDialog } from './CollectionNameDialog'
import { useCollectionList, useCollections } from './LibraryProvider'

/** Every collection as a chip: tap to put the book in or take it out. */
export function BookCollections({ bookId }: { bookId: string }) {
  const store = useCollections()
  const collections = useCollectionList()
  const [creating, setCreating] = useState(false)
  return (
    <View style={styles.root}>
      {collections.length > 0 ? (
        <View style={styles.chips}>
          {collections.map(({ id, name, bookIds }) => {
            const inside = bookIds.includes(bookId)
            return (
              <FilterChip
                key={id}
                role="checkbox"
                label={name}
                selected={inside}
                onPress={() => store.changeBooks(id, inside ? { remove: [bookId] } : { add: [bookId] })}
              />
            )
          })}
        </View>
      ) : null}
      <Button label="Nueva colección" variant="text" icon="add" onPress={() => setCreating(true)} style={styles.create} />
      {creating ? <CollectionNameDialog bookIds={[bookId]} onClose={() => setCreating(false)} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
  create: { alignSelf: 'flex-start', marginLeft: -spacing.md },
})
