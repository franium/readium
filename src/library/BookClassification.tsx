import { useRouter } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Button } from '@/ui/Button'
import { Dialog, dialogActions } from '@/ui/Dialog'
import { FieldDialog } from '@/ui/FieldDialog'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { Section, sectionAction } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { useBooks, useLibrary } from './LibraryProvider'
import { positionChoices, respelledSeries, SERIES_NAME_MAX, seriesId } from './series'
import { TOPIC_LABEL, TOPICS } from './topics'
import { useCoverTint } from './useCoverTint'

const parsePosition = (text: string): number | null => (text.trim() === '' ? null : Number(text.trim().replace(',', '.')))
const positionText = (position: number) => String(position).replace('.', ',')

/** The saga of a book, found on its own and corrected here: its name and the volume number. */
export function SeriesSection({ book }: { book: Book }) {
  const router = useRouter()
  const theme = useTheme()
  const library = useLibrary()
  const books = useBooks()
  const [editing, setEditing] = useState<'name' | 'number' | null>(null)
  const series = book.series

  return (
    <>
      <Section
        title="Serie"
        trailing={
          <Button
            label={series ? 'Cambiar' : 'Añadir a una serie'}
            accessibilityHint={series ? 'Cambia la serie del libro' : undefined}
            variant="text"
            icon={series ? 'edit' : 'add'}
            onPress={() => setEditing('name')}
            style={sectionAction}
          />
        }
      >
        {series ? (
          <View style={[styles.series, { backgroundColor: theme.surfaceContainer }]}>
            <PressableScale
              accessibilityRole="button"
              accessibilityHint="Abre la serie"
              onPress={() => router.push({ pathname: '/series/[id]', params: { id: seriesId(series.name) } })}
              pressedScale={0.98}
              rippleColor={theme.ripple}
              style={styles.seriesName}
            >
              <Icon name="auto_stories" color={theme.primary} />
              <Text variant="bodyLarge" style={styles.flex}>
                {series.name}
              </Text>
              <Icon name="chevron_right" />
            </PressableScale>
            <View style={[styles.divider, { backgroundColor: theme.outlineVariant }]} />
            <PositionPicker
              position={series.position}
              onChange={(position) => library.setSeries(book.id, { ...series, position })}
              onWrite={() => setEditing('number')}
            />
          </View>
        ) : null}
      </Section>
      {editing === 'name' ? (
        <FieldDialog
          key="name"
          title="Serie"
          initial={series?.name ?? ''}
          input={{ maxLength: SERIES_NAME_MAX, autoCapitalize: 'sentences' }}
          validate={(text) => (seriesId(text) === '' ? 'Escribe un nombre.' : null)}
          onSubmit={(name) => {
            haptic.confirm()
            setEditing(null)
            const respelled = respelledSeries(books, book, name)
            if (respelled) library.setSeries(book.id, respelled)
            // The number is picked on the page, once the book is in the series.
            else library.assignSeries([book.id], name, { numbered: false })
          }}
          onDismiss={() => setEditing(null)}
          secondary={
            series
              ? {
                  label: 'Quitar',
                  onPress: () => {
                    setEditing(null)
                    library.setSeries(book.id, null)
                  },
                }
              : undefined
          }
        />
      ) : editing === 'number' && series ? (
        <FieldDialog
          key="number"
          title="Número en la serie"
          supporting="Déjalo vacío si no lo sabes."
          initial={series.position === null ? '' : positionText(series.position)}
          input={{ keyboardType: 'decimal-pad', maxLength: 5 }}
          validate={(text) => (Number.isNaN(parsePosition(text)) ? 'Escribe un número, como 2 o 2,5.' : null)}
          onSubmit={(text) => {
            haptic.confirm()
            setEditing(null)
            library.setSeries(book.id, { ...series, position: parsePosition(text) })
          }}
          onDismiss={() => setEditing(null)}
        />
      ) : null}
    </>
  )
}

type PositionPickerProps = { position: number | null; onChange: (position: number) => void; onWrite: () => void }

/** The volume number in one tap; the last pill opens the dialog to write any other, and shows it. */
function PositionPicker({ position, onChange, onWrite }: PositionPickerProps) {
  const theme = useTheme()
  const choices = positionChoices(position)
  const other = position !== null && !choices.includes(position) ? positionText(position) : null
  const colors = (selected: boolean) => ({
    backgroundColor: selected ? theme.secondaryContainer : theme.surfaceContainerLowest,
    borderColor: selected ? theme.secondaryContainer : theme.surfaceContainerLowest,
  })
  const ink = (selected: boolean) => (selected ? theme.onSecondaryContainer : theme.onSurface)
  return (
    <View style={styles.picker}>
      <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
        Número en la serie
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Número en la serie" style={styles.positions}>
        {choices.map((choice) => {
          const selected = choice === position
          return (
            <PressableScale
              key={choice}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`Número ${choice}`}
              hitSlop={PILL_SLOP}
              haptic
              rippleColor={theme.ripple}
              onPress={() => {
                if (!selected) onChange(choice)
              }}
              style={[styles.position, colors(selected)]}
            >
              <Text variant="labelLarge" color={ink(selected)}>
                {choice}
              </Text>
            </PressableScale>
          )
        })}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={other ? `Número ${other}, elegido` : 'Otro número'}
          accessibilityHint="Escribe otro número"
          hitSlop={PILL_SLOP}
          haptic
          rippleColor={theme.ripple}
          onPress={onWrite}
          style={[styles.position, other ? colors(true) : { backgroundColor: theme.surface, borderColor: theme.outline }]}
        >
          <Text variant="labelLarge" color={ink(other !== null)} numberOfLines={1}>
            {other ?? '…'}
          </Text>
        </PressableScale>
      </View>
    </View>
  )
}

/** The pills are 40dp tall: with this, a 48dp target. */
const PILL_SLOP = { top: 4, bottom: 4 }

/** The topics of a book, as quiet pills under its title, in the colour of its cover. Tapping them opens the sheet to choose others. */
export function TopicPills({ book }: { book: Book }) {
  const theme = useTheme()
  const [choosing, setChoosing] = useState(false)
  const labels = (book.topics ?? []).map((topic) => TOPIC_LABEL[topic])
  const tint = useCoverTint(labels.length > 0 ? book.coverUrl : null)
  const { background, ink } = (theme.isDark ? tint?.dark : tint?.light) ?? { background: theme.surfaceContainerHigh, ink: theme.onSurfaceVariant }
  return (
    <>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={labels.length > 0 ? `Temas: ${labels.join(', ')}` : 'Añadir temas'}
        accessibilityHint={labels.length > 0 ? 'Cambia los temas del libro' : undefined}
        haptic
        pressedScale={0.96}
        onPress={() => setChoosing(true)}
        style={styles.topics}
      >
        {labels.length > 0 ? (
          labels.map((label) => (
            <View key={label} style={[styles.topic, { backgroundColor: background, borderColor: background }]}>
              <Text variant="labelLarge" color={ink}>
                {label}
              </Text>
            </View>
          ))
        ) : (
          <View style={[styles.topic, { borderColor: theme.outlineVariant }]}>
            <Icon name="add" size={18} color={theme.onSurfaceVariant} />
            <Text variant="labelLarge" color={theme.onSurfaceVariant}>
              Añadir temas
            </Text>
          </View>
        )}
      </PressableScale>
      {choosing ? <TopicsSheet book={book} onDismiss={() => setChoosing(false)} /> : null}
    </>
  )
}

/** Every topic to choose from; each tap is saved. */
function TopicsSheet({ book, onDismiss }: { book: Book; onDismiss: () => void }) {
  const theme = useTheme()
  const library = useLibrary()
  const { height } = useWindowDimensions()
  const topics = book.topics ?? []
  return (
    // On the usual colour of a dialog, the chosen chips would hardly show.
    <Dialog title="Temas" placement="sheet" color={theme.surface} onDismiss={onDismiss}>
      {(leave) => (
        <>
          <ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={styles.chips} showsVerticalScrollIndicator={false}>
            {TOPICS.map((topic) => {
              const selected = topics.includes(topic)
              return (
                <FilterChip
                  key={topic}
                  role="checkbox"
                  label={TOPIC_LABEL[topic]}
                  selected={selected}
                  onPress={() => library.setTopics(book.id, selected ? topics.filter((t) => t !== topic) : [...topics, topic])}
                />
              )
            })}
          </ScrollView>
          <View style={dialogActions}>
            <Button label="Listo" variant="text" onPress={() => leave(onDismiss)} />
          </View>
        </>
      )}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  series: { borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingBottom: spacing.md, overflow: 'hidden' },
  seriesName: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52, paddingVertical: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth },
  picker: { gap: spacing.sm, paddingTop: spacing.md },
  positions: { flexDirection: 'row', gap: spacing.xs },
  position: { flex: 1, minHeight: 40, borderWidth: 1, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // 32dp pills in a 48dp target.
  topics: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  topic: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderWidth: 1, borderRadius: radius.full, paddingHorizontal: spacing.md },
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
})
