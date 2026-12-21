import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import { DialogFrame } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { enterFromSide } from '@/ui/motion'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { readingMonth, type ReadingDay } from './month'

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const DAY_NAME = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
const SWIPE_SLOP = 16
const SWIPE_DISTANCE = 64
const SWIPE_VELOCITY = 500

type Props = {
  readDays: readonly string[]
  now: number
  onToggle: (date: number, read: boolean) => void
  onDismiss: () => void
}

/**
 * The month of reading days, in a sheet from the bottom: arrows or a swipe move between months,
 * a tap marks a day or takes the mark back. The circles are those of the week strip, with the day's number.
 */
export function ReadingCalendar({ readDays, now, onToggle, onDismiss }: Props) {
  const theme = useTheme()
  const [{ offset, direction }, setView] = useState<{ offset: number; direction: 'forward' | 'back' }>({ offset: 0, direction: 'back' })
  const month = readingMonth(readDays, now, offset)
  const canGoForward = offset < 0

  // The arrows tick by themselves; a swipe asks for its own.
  const go = (step: -1 | 1, swiped = false) => {
    if (step === 1 && !canGoForward) return
    if (swiped) haptic.tick()
    setView({ offset: offset + step, direction: step === 1 ? 'forward' : 'back' })
  }
  const swipe = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-SWIPE_SLOP, SWIPE_SLOP],
    failOffsetY: [-SWIPE_SLOP, SWIPE_SLOP],
    onDeactivate: (event) => {
      if (event.canceled) return
      if (event.translationX < -SWIPE_DISTANCE || event.velocityX < -SWIPE_VELOCITY) go(1, true)
      else if (event.translationX > SWIPE_DISTANCE || event.velocityX > SWIPE_VELOCITY) go(-1, true)
    },
  })
  const toggle = ({ date, read }: ReadingDay) => {
    if (read) haptic.toggle()
    else haptic.confirm()
    onToggle(date, !read)
  }

  return (
    <DialogFrame onDismiss={onDismiss} color={theme.surfaceContainerLow} placement="sheet">
      {() => (
        <>
          <View style={styles.nav}>
            <View style={styles.title}>
              <Text variant="titleLarge" accessibilityRole="header">
                {month.title.charAt(0).toUpperCase() + month.title.slice(1)}
              </Text>
              <Text variant="labelLarge" color={theme.accent} accessibilityLiveRegion="polite">
                {month.read === 0 ? 'Ningún día leído' : month.read === 1 ? '1 día leído' : `${month.read} días leídos`}
              </Text>
            </View>
            <IconButton icon="chevron_left" accessibilityLabel="Mes anterior" onPress={() => go(-1)} />
            <IconButton icon="chevron_right" accessibilityLabel="Mes siguiente" onPress={() => go(1)} disabled={!canGoForward} />
          </View>
          <GestureDetector gesture={swipe}>
            <View style={styles.grid}>
              <View style={styles.row}>
                {LETTERS.map((letter) => (
                  <View key={letter} style={styles.cell}>
                    <Text variant="bodySmall" color={theme.onSurfaceVariant}>
                      {letter}
                    </Text>
                  </View>
                ))}
              </View>
              <Animated.View key={offset} entering={enterFromSide(direction)} style={styles.weeks}>
                {month.weeks.map((week, row) => (
                  <View key={row} style={styles.row}>
                    {week.map((day, column) => {
                      if (!day) return <View key={column} style={styles.cell} />
                      return <DayCell key={column} day={day} onPress={() => toggle(day)} />
                    })}
                  </View>
                ))}
              </Animated.View>
            </View>
          </GestureDetector>
        </>
      )}
    </DialogFrame>
  )
}

/** A day as the week strip draws it: read in the container colour, today in primary, days to come filled in softly. */
function DayCell({ day, onPress }: { day: ReadingDay; onPress: () => void }) {
  const theme = useTheme()
  const isToday = day.when === 'today'
  const future = day.when === 'future'
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={`${DAY_NAME.format(day.date)}${isToday ? ', hoy' : ''}, leído`}
      accessibilityState={{ checked: day.read, disabled: future }}
      disabled={future}
      onPress={onPress}
      pressedScale={0.9}
      style={styles.cell}
    >
      <View
        style={[
          styles.circle,
          day.read
            ? { backgroundColor: theme.primaryContainer, borderColor: theme.primaryContainer }
            : isToday
              ? { backgroundColor: theme.primary, borderColor: theme.primary }
              : future
                ? { backgroundColor: theme.surfaceContainerHigh, borderColor: theme.surfaceContainerHigh }
                : { borderColor: theme.outline },
        ]}
      >
        <Text
          variant="labelMedium"
          emphasized={isToday || day.read}
          color={day.read ? theme.onPrimaryContainer : isToday ? theme.onPrimary : theme.onSurfaceVariant}
        >
          {day.day}
        </Text>
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', marginRight: -spacing.md },
  title: { flex: 1 },
  grid: { gap: spacing.xs, marginHorizontal: -spacing.sm },
  weeks: { gap: spacing.xs },
  row: { flexDirection: 'row' },
  // A seventh each and 48dp high: the whole cell takes the tap, as in the week strip.
  cell: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 32, height: 32, borderRadius: radius.full, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
})
