import { StyleSheet, View } from 'react-native'
import { FilterChip } from '@/ui/FilterChip'
import { Section } from '@/ui/Section'
import { spacing } from '@/ui/theme'
import { FORMAT_LABEL, FORMATS, type Book } from './book'
import { useLibrary } from './LibraryProvider'

/** The reader's own copy: how they have it. */
export function CopySection({ book }: { book: Book }) {
  const library = useLibrary()
  return (
    <Section title="Tu ejemplar">
      <View accessibilityRole="radiogroup" accessibilityLabel="Formato" style={styles.chips}>
        {FORMATS.map((format) => (
          <FilterChip
            key={format}
            label={FORMAT_LABEL[format]}
            selected={book.format === format}
            onPress={() => library.setFormat(book.id, book.format === format ? null : format)}
          />
        ))}
      </View>
    </Section>
  )
}

const styles = StyleSheet.create({
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
})
