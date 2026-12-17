import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { FieldDialog } from '@/ui/FieldDialog'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { useBooks, useLibrary } from './LibraryProvider'
import { SERIES_NAME_MAX, seriesGroups, seriesId, volumeLabel } from './series'
import { TOPIC_LABEL, TOPICS } from './topics'

/** The series and topics of a book: found on their own, corrected here. */
export function BookClassification({ book }: { book: Book }) {
  return (
    <View style={styles.root}>
      <SeriesRow book={book} />
      <Topics book={book} />
    </View>
  )
}

const parsePosition = (text: string): number | null => (text.trim() === '' ? null : Number(text.trim().replace(',', '.')))

function SeriesRow({ book }: { book: Book }) {
  const router = useRouter()
  const theme = useTheme()
  const library = useLibrary()
  const books = useBooks()
  /** The dialog asks one thing at a time: the name, then the number. */
  const [step, setStep] = useState<'name' | 'number' | null>(null)
  const [name, setName] = useState('')
  const series = book.series

  const save = (position: number | null) => {
    haptic.confirm()
    setStep(null)
    // Joining a series already here takes its exact name, and the id that finds the next volume.
    const known = seriesGroups(books).find((g) => g.id === seriesId(name))
    const key = known?.key ?? (series && seriesId(series.name) === seriesId(name) ? series.key : undefined)
    library.setSeries(book.id, { name: known?.name ?? name.trim(), position, ...(key && { key }) })
  }

  return (
    <>
      {series ? (
        <View style={[styles.series, { backgroundColor: theme.surfaceContainer }]}>
          <PressableScale
            accessibilityRole="button"
            accessibilityHint="Abre la serie"
            onPress={() => router.push({ pathname: '/series/[id]', params: { id: seriesId(series.name) } })}
            pressedScale={0.98}
            rippleColor={theme.ripple}
            style={styles.seriesMain}
          >
            <Icon name="auto_stories" color={theme.primary} />
            <View style={styles.flex}>
              <Text variant="bodyLarge" numberOfLines={2}>
                {series.name}
              </Text>
              {volumeLabel(series) ? (
                <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
                  {volumeLabel(series)}
                </Text>
              ) : null}
            </View>
          </PressableScale>
          <IconButton icon="edit" accessibilityLabel="Cambiar la serie" onPress={() => setStep('name')} />
        </View>
      ) : (
        <Button label="Añadir a una serie" variant="text" icon="add" onPress={() => setStep('name')} style={styles.textAction} />
      )}
      {step === 'name' ? (
        <FieldDialog
          key="name"
          title="Serie"
          initial={series?.name ?? ''}
          submitLabel="Siguiente"
          input={{ maxLength: SERIES_NAME_MAX, autoCapitalize: 'sentences' }}
          validate={(text) => (seriesId(text) === '' ? 'Escribe un nombre.' : null)}
          onSubmit={(text) => {
            setName(text)
            setStep('number')
          }}
          onDismiss={() => setStep(null)}
          secondary={
            series
              ? {
                  label: 'Quitar',
                  onPress: () => {
                    setStep(null)
                    library.setSeries(book.id, null)
                  },
                }
              : undefined
          }
        />
      ) : step === 'number' ? (
        <FieldDialog
          key="number"
          title="Número en la serie"
          supporting="Déjalo vacío si no lo sabes."
          initial={series?.position != null ? String(series.position).replace('.', ',') : ''}
          input={{ keyboardType: 'decimal-pad', maxLength: 5 }}
          validate={(text) => (Number.isNaN(parsePosition(text)) ? 'Escribe un número, como 2 o 2,5.' : null)}
          onSubmit={(text) => save(parsePosition(text))}
          onDismiss={() => setStep(null)}
        />
      ) : null}
    </>
  )
}

function Topics({ book }: { book: Book }) {
  const library = useLibrary()
  const [editing, setEditing] = useState(false)
  const topics = book.topics ?? []
  const shown = editing ? TOPICS : topics
  return (
    <>
      {shown.length > 0 ? (
        <View style={styles.chips}>
          {shown.map((topic) => {
            const selected = topics.includes(topic)
            return (
              <FilterChip
                key={topic}
                role="checkbox"
                label={TOPIC_LABEL[topic]}
                selected={selected}
                onPress={() => {
                  if (!editing) return setEditing(true)
                  library.setTopics(book.id, selected ? topics.filter((t) => t !== topic) : [...topics, topic])
                }}
              />
            )
          })}
        </View>
      ) : null}
      <Button
        label={editing ? 'Listo' : topics.length > 0 ? 'Cambiar temas' : 'Elegir temas'}
        variant="text"
        icon={editing ? 'check' : topics.length > 0 ? 'edit' : 'add'}
        onPress={() => setEditing(!editing)}
        style={styles.textAction}
      />
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { gap: spacing.xs },
  series: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.sm, paddingRight: spacing.xs },
  seriesMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
  textAction: { alignSelf: 'flex-start', marginLeft: -spacing.md },
})
