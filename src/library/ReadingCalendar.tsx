import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions } from '@/ui/Dialog'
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
const CELL = 40

type Props = {
  readDays: readonly string[]
  now: number
  onToggle: (date: number, read: boolean) => void
  onDismiss: () => void
}

/**
 * The month of reading days, after the Android 16 date picker: arrows or a swipe move between months,
 * a tap marks a day or takes the mark back. Days in a row join into one band, as a range would.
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
    <DialogFrame onDismiss={onDismiss}>
      {(leave) => (
        <>
          <View style={styles.header}>
            <Text variant="labelLarge" color={theme.onSurfaceVariant}>
              Días de lectura
            </Text>
            <Text variant="headlineSmall" accessibilityLiveRegion="polite">
              {month.read === 0 ? 'Ningún día leído' : month.read === 1 ? '1 día leído' : `${month.read} días leídos`}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.outlineVariant }]} />
          <View style={styles.nav}>
            <Text variant="titleSmall" color={theme.onSurfaceVariant} style={styles.title} accessibilityRole="header">
              {month.title.charAt(0).toUpperCase() + month.title.slice(1)}
            </Text>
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
                      const joinsBefore = day.read && week[column - 1]?.read === true
                      const joinsAfter = day.read && week[column + 1]?.read === true
                      return (
                        <View key={column} style={styles.cell}>
                          {joinsBefore ? <View style={[styles.band, styles.bandBefore, { backgroundColor: theme.primaryContainer }]} /> : null}
                          {joinsAfter ? <View style={[styles.band, styles.bandAfter, { backgroundColor: theme.primaryContainer }]} /> : null}
                          <DayCell day={day} onPress={() => toggle(day)} />
                        </View>
                      )
                    })}
                  </View>
                ))}
              </Animated.View>
            </View>
          </GestureDetector>
          <View style={dialogActions}>
            <Button label="Listo" variant="text" onPress={() => leave(onDismiss)} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

function DayCell({ day, onPress }: { day: ReadingDay; onPress: () => void }) {
  const theme = useTheme()
  const isToday = day.when === 'today'
  const future = day.when === 'future'
  const color = day.read ? theme.onPrimary : isToday ? theme.primary : theme.onSurface
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={`${DAY_NAME.format(day.date)}${isToday ? ', hoy' : ''}, leído`}
      accessibilityState={{ checked: day.read, disabled: future }}
      disabled={future}
      onPress={onPress}
      pressedScale={0.88}
      rippleColor={theme.ripple}
      style={[
        styles.day,
        day.read && { backgroundColor: theme.primary },
        isToday && !day.read && { borderWidth: 1, borderColor: theme.primary },
        future && styles.future,
      ]}
    >
      <Text variant="bodyLarge" color={color} emphasized={isToday || day.read}>
        {day.day}
      </Text>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: -spacing.xl },
  nav: { flexDirection: 'row', alignItems: 'center', marginVertical: -spacing.sm, marginRight: -spacing.md },
  title: { flex: 1 },
  grid: { gap: spacing.xs, marginHorizontal: -spacing.sm },
  weeks: { gap: spacing.xs },
  row: { flexDirection: 'row' },
  // A seventh each; at least 40dp, and the row grows with the dialog.
  cell: { flex: 1, height: CELL + spacing.sm, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', top: spacing.xs, bottom: spacing.xs },
  bandBefore: { left: 0, right: '50%' },
  bandAfter: { left: '50%', right: 0 },
  day: { width: CELL, height: CELL, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  future: { opacity: 0.38 },
})
