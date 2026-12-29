import { useState } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Button } from '@/ui/Button'
import { ButtonGroup } from '@/ui/ButtonGroup'
import { Dialog, dialogActions } from '@/ui/Dialog'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { CHALLENGE_RULE, challengeCandidates, challengeTitle, openSeries, TARGET_MAX, type ChallengeDraft } from './challenges'
import { useBooks } from './LibraryProvider'
import { seriesId } from './series'
import { TOPIC_LABEL, TOPICS } from './topics'

type Props = {
  initial: ChallengeDraft
  /** The years to choose from; one alone is not asked. */
  years: readonly number[]
  submitLabel: string
  onSubmit: (draft: ChallengeDraft, year: number) => void
  onDismiss: () => void
}

/** Adjusts a challenge: how many, of which topic or which series, and for which year. */
export function ChallengeSheet({ initial, years, submitLabel, onSubmit, onDismiss }: Props) {
  const theme = useTheme()
  const books = useBooks()
  const { height } = useWindowDimensions()
  const [now] = useState(Date.now)
  const [draft, setDraft] = useState(initial)
  // By the end of the year, the next one is what there is time for.
  const [year, setYear] = useState(years.at(-1) ?? new Date(now).getFullYear())
  const waiting = challengeCandidates(draft, books, now).length
  const series = openSeries(books)
  return (
    <Dialog title={challengeTitle(draft)} supporting={CHALLENGE_RULE[draft.kind]} placement="sheet" color={theme.surface} onDismiss={onDismiss}>
      {(leave) => (
        <>
          {draft.kind === 'series' ? (
            series.length > 1 ? (
              <ScrollView style={{ maxHeight: height * 0.4 }} contentContainerStyle={styles.chips} showsVerticalScrollIndicator={false}>
                {series.map(({ name }) => (
                  <FilterChip key={name} label={name} selected={seriesId(name) === seriesId(draft.series)} onPress={() => setDraft({ kind: 'series', series: name })} />
                ))}
              </ScrollView>
            ) : null
          ) : (
            <View style={styles.stepper}>
              <IconButton icon="remove" variant="tonal" accessibilityLabel="Uno menos" disabled={draft.target <= 1} onPress={() => setDraft({ ...draft, target: draft.target - 1 })} />
              <Text variant="displayMedium" color={theme.primary} accessibilityLiveRegion="polite" style={styles.target}>
                {draft.target}
              </Text>
              <IconButton icon="add" variant="tonal" accessibilityLabel="Uno más" disabled={draft.target >= TARGET_MAX} onPress={() => setDraft({ ...draft, target: draft.target + 1 })} />
            </View>
          )}
          {draft.kind === 'topic' ? (
            <ScrollView style={{ maxHeight: height * 0.3 }} contentContainerStyle={styles.chips} showsVerticalScrollIndicator={false}>
              {TOPICS.map((topic) => (
                <FilterChip key={topic} label={TOPIC_LABEL[topic]} selected={topic === draft.topic} onPress={() => setDraft({ ...draft, topic })} />
              ))}
            </ScrollView>
          ) : null}
          <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
            {waiting === 0 ? 'Ahora mismo no tienes ninguno pendiente que encaje.' : waiting === 1 ? 'Tienes 1 libro pendiente que encaja.' : `Tienes ${waiting} libros pendientes que encajan.`}
          </Text>
          {years.length > 1 ? (
            <ButtonGroup accessibilityLabel="Año del reto" value={String(year)} onChange={(value) => setYear(Number(value))} options={years.map((value) => ({ value: String(value), label: `Para ${value}` }))} />
          ) : null}
          <View style={dialogActions}>
            <Button label="Cancelar" variant="text" onPress={() => leave(onDismiss)} />
            <Button
              label={submitLabel}
              onPress={() => {
                haptic.confirm()
                leave(() => onSubmit(draft, year))
              }}
            />
          </View>
        </>
      )}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  target: { minWidth: 72, textAlign: 'center' },
  // Rows 16dp apart, so the 48dp targets of the chips do not overlap.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.xs },
})
