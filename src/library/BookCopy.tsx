import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { FieldDialog } from '@/ui/FieldDialog'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { Section, sectionAction } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { useNow } from '@/ui/useNow'
import { FORMAT_LABEL, FORMATS, LOAN_NAME_MAX, type Book } from './book'
import { useLibrary } from './LibraryProvider'
import { lentFor } from './loans'

/** The reader's own copy: how they have it, and who has it now. */
export function CopySection({ book }: { book: Book }) {
  const theme = useTheme()
  const library = useLibrary()
  const now = useNow()
  const [lending, setLending] = useState(false)
  const loan = book.lentTo
  return (
    <>
      <Section
        title="Tu ejemplar"
        trailing={
          // With no copy there is nothing to lend.
          book.wanted ? undefined : loan ? (
            <Button
              label="Me lo devolvió"
              variant="text"
              icon="check"
              onPress={() => {
                haptic.confirm()
                library.setLoan(book.id, null)
              }}
              style={sectionAction}
            />
          ) : (
            <Button label="Prestarlo" variant="text" icon="add" onPress={() => setLending(true)} style={sectionAction} />
          )
        }
      >
        <View accessibilityRole="radiogroup" accessibilityLabel="Formato" style={styles.chips}>
          {FORMATS.map((format) => (
            <FilterChip
              key={format}
              label={FORMAT_LABEL[format]}
              selected={book.format === format}
              onPress={() => library.setFormat(book.id, book.format === format ? null : format)}
            />
          ))}
          {/* Reading it or having read it means having had a copy. */}
          {book.shelf === 'want' || book.shelf === 'dropped' ? (
            <FilterChip
              label="Aún no lo tengo"
              selected={book.wanted === true}
              onPress={() => library.setWanted(book.id, !book.wanted)}
            />
          ) : null}
        </View>
        {loan ? (
          <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
            Prestado a <Text variant="bodyLarge" emphasized color={theme.onSurface}>{loan.name}</Text> {lentFor(loan.at, now)}.
          </Text>
        ) : null}
      </Section>
      {lending ? (
        <FieldDialog
          title="¿A quién se lo prestas?"
          supporting="Te lo recordaremos en Perfil, en Prestados."
          initial=""
          input={{ maxLength: LOAN_NAME_MAX, autoCapitalize: 'words' }}
          validate={(name) => (name.trim() === '' ? 'Escribe un nombre.' : null)}
          submitLabel="Prestar"
          onSubmit={(name) => {
            haptic.confirm()
            setLending(false)
            library.setLoan(book.id, name)
          }}
          onDismiss={() => setLending(false)}
        />
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
})
