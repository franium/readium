import { StyleSheet, View } from 'react-native'
import { Text } from '@/ui/Text'
import { Section } from '@/ui/Section'
import { spacing, useTheme } from '@/ui/theme'
import type { DayLevel, YearDays } from './year-days'

const INITIALS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MONTH_DAYS = Array.from({ length: 31 }, (_, day) => day)
const STRENGTH: Record<DayLevel, number> = { 0: 0.1, 1: 0.35, 2: 0.65, 3: 1 }
const LEVELS: readonly DayLevel[] = [0, 1, 2, 3]

type Props = {
  days: YearDays
  /** The days read, in full; the rest are fainter tones of it. */
  color: string
  /** Of the initials of the months, left out without it: they need a row of 11dp. */
  ink?: string
  height: number
  gap: number
}

/** A year at a glance: a row a month and a square a day, stronger the more was read. */
export function YearDaysGrid({ days, color, ink, height, gap }: Props) {
  return (
    <View style={{ gap }}>
      {days.months.map((month, index) => (
        <View key={index} style={[styles.row, { height, gap }]}>
          {ink ? (
            <Text variant="labelSmall" color={ink} allowFontScaling={false} style={[styles.initial, { lineHeight: height }]}>
              {INITIALS[index]}
            </Text>
          ) : null}
          {MONTH_DAYS.map((day) => {
            const level = month[day]
            // A day to come, or one the month does not have, keeps its place.
            return <View key={day} style={[styles.day, level === undefined || level === null ? null : { backgroundColor: color, opacity: STRENGTH[level] }]} />
          })}
        </View>
      ))}
    </View>
  )
}

/** What the tones mean. */
function DaysLegend({ color, ink }: { color: string; ink: string }) {
  return (
    <View style={styles.legend} importantForAccessibility="no-hide-descendants">
      <Text variant="labelMedium" color={ink}>
        Menos
      </Text>
      {LEVELS.map((level) => (
        <View key={level} style={[styles.sample, { backgroundColor: color, opacity: STRENGTH[level] }]} />
      ))}
      <Text variant="labelMedium" color={ink}>
        Más
      </Text>
    </View>
  )
}

const MONTH_NAME = new Intl.DateTimeFormat('es-ES', { month: 'long' })

const spoken = (months: YearDays['months']) =>
  `Días de lectura cada mes: ${months
    .map((month) => month.filter((level) => level).length)
    .flatMap((count, month) => (count > 0 ? [`${MONTH_NAME.format(new Date(2026, month, 1))}, ${count}`] : []))
    .join('; ')}`

/** The grid in a card, with how many days were read; nothing while there is none. */
export function YearDaysSection({ days, title }: { days: YearDays; title: string }) {
  const theme = useTheme()
  if (days.read === 0) return null
  return (
    <Section
      title={title}
      trailing={
        <Text variant="figure" color={theme.primary}>
          {days.read === 1 ? '1 día leyendo' : `${days.read} días leyendo`}
        </Text>
      }
    >
      <View accessible accessibilityLabel={spoken(days.months)} style={styles.card}>
        <YearDaysGrid days={days} color={theme.primary} ink={theme.onSurfaceVariant} height={11} gap={2} />
        {days.shaded ? <DaysLegend color={theme.primary} ink={theme.onSurfaceVariant} /> : null}
      </View>
    </Section>
  )
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  initial: { width: 14, fontSize: 9, letterSpacing: 0 },
  day: { flex: 1, borderRadius: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.xs },
  sample: { width: 10, height: 10, borderRadius: 2 },
})
