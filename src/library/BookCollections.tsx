import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { FilterChip } from '@/ui/FilterChip'
import { Section, sectionAction } from '@/ui/Section'
import { spacing } from '@/ui/theme'
import { CollectionNameDialog } from './CollectionNameDialog'
import { useCollectionList, useCollections } from './LibraryProvider'

/** Every collection as a chip: tap to put the book in or take it out. */
export function CollectionsSection({ bookId }: { bookId: string }) {
  const store = useCollections()
  const collections = useCollectionList()
  const [creating, setCreating] = useState(false)
  return (
    <>
      <Section
        title="Colecciones"
        trailing={<Button label="Nueva colección" variant="text" icon="add" onPress={() => setCreating(true)} style={sectionAction} />}
      >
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
      </Section>
      {creating ? <CollectionNameDialog bookIds={[bookId]} onClose={() => setCreating(false)} /> : null}
    </>
  )
}

const styles = StyleSheet.create({
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
})
