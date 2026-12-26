import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { ReadingWeek } from './month'

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

type Props = {
  days: ReadingWeek['days']
  /** Marks a day as read, or takes the mark back. */
  onToggle: (date: number, read: boolean) => void
  /** Opens the whole month, for the days before this week. */
  onOpenMonth?: () => void
}

/** The week, a circle a day: tap one to mark it as read, hold one to see the month. Today wears the primary colour, filled once it is marked; days to come wait, filled in softly. */
export function WeekStrip({ days, onToggle, onOpenMonth }: Props) {
  const theme = useTheme()
  const today = days.find((day) => day.when === 'today')
  const toggle = ({ date, read }: ReadingWeek['days'][number]) => {
    if (read) haptic.toggle()
    else haptic.confirm()
    onToggle(date, !read)
  }
  return (
    <View style={styles.root}>
      <View style={styles.days}>
        {days.map((day, index) => {
          const isToday = day.when === 'today'
          const future = day.when === 'future'
          return (
            <PressableScale
              key={day.date}
              accessibilityRole="checkbox"
              accessibilityLabel={`${NAMES[index]}${isToday ? ', hoy' : ''}, leído`}
              accessibilityState={{ checked: day.read, disabled: future }}
              disabled={future}
              onPress={() => toggle(day)}
              onLongPress={onOpenMonth}
              accessibilityActions={onOpenMonth ? [{ name: 'longpress', label: 'Ver el mes' }] : undefined}
              onAccessibilityAction={onOpenMonth}
              pressedScale={0.9}
              style={styles.day}
            >
              <Text variant="labelMedium" color={isToday ? theme.primary : theme.onSurfaceVariant} emphasized={isToday}>
                {LETTERS[index]}
              </Text>
              <View
                style={[
                  styles.circle,
                  isToday
                    ? { backgroundColor: day.read ? theme.primary : undefined, borderColor: theme.primary }
                    : day.read
                      ? { backgroundColor: theme.primaryContainer, borderColor: theme.primaryContainer }
                      : future
                        ? { backgroundColor: theme.surfaceContainerHigh, borderColor: theme.surfaceContainerHigh }
                        : { borderColor: theme.outline },
                ]}
              >
                {day.read ? (
                  <Icon name="check" size={18} color={isToday ? theme.onPrimary : theme.onPrimaryContainer} />
                ) : isToday ? (
                  <Icon name="menu_book" size={18} color={theme.primary} />
                ) : null}
              </View>
            </PressableScale>
          )
        })}
      </View>
      {/* Stays in its place once pressed; another tap takes the mark back. */}
      {today ? (
        <Button
          label={today.read ? 'Lectura de hoy registrada' : 'He leído hoy'}
          variant={today.read ? 'text' : 'tonal'}
          icon="check_circle"
          accessibilityHint={today.read ? 'Quita la marca de hoy' : 'Marca el día de hoy como leído'}
          onPress={() => toggle(today)}
          style={today.read && { backgroundColor: theme.primaryContainer }}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  // Each day takes a seventh, for a 48dp target; the first and last circles still meet the card's margin.
  days: { flexDirection: 'row', marginHorizontal: -spacing.sm },
  day: { flex: 1, alignItems: 'center', gap: spacing.xs },
  circle: { width: 32, height: 32, borderRadius: radius.full, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
})
