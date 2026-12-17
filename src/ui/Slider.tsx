import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import { haptic } from './haptics'
import { valueAtPosition } from './slider-math'
import { radius, useTheme } from './theme'

const THUMB = 24
const TRACK = 8
/** What a screen reader moves at a time. */
const STEP_RATIO = 0.05

type Props = {
  value: number
  max: number
  accessibilityLabel: string
  /** What a screen reader says for the value. */
  valueText: string
  trackColor: string
  /** Called on every whole value under the finger. */
  onChange: (value: number) => void
  /** Called once the finger lifts. */
  onRelease?: () => void
}

/** A progress bar with a thumb: drag it, or tap anywhere on it. */
export function Slider({ value, max, accessibilityLabel, valueText, trackColor, onChange, onRelease }: Props) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const last = useRef(value)
  const travel = Math.max(0, width - THUMB)
  const left = max > 0 ? Math.min(1, value / max) * travel : 0

  const move = (x: number) => {
    const next = valueAtPosition(x - THUMB / 2, travel, max)
    if (next === last.current) return
    // A tick every 10 %: one per page would buzz.
    if (Math.floor((next / max) * 10) !== Math.floor((last.current / max) * 10)) haptic.tick()
    last.current = next
    onChange(next)
  }

  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-4, 4],
    onActivate: (event) => {
      last.current = value
      move(event.x)
    },
    onUpdate: (event) => move(event.x),
    onDeactivate: () => onRelease?.(),
  })
  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (event) => {
      if (event.canceled) return
      last.current = value
      move(event.x)
      onRelease?.()
    },
  })
  const gesture = useExclusiveGestures(pan, tap)

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: valueText }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const step = Math.max(1, Math.round(max * STEP_RATIO))
          const delta = event.nativeEvent.actionName === 'increment' ? step : -step
          onChange(Math.min(max, Math.max(0, value + delta)))
        }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={styles.root}
      >
        <View style={[styles.track, { backgroundColor: trackColor }]}>
          <View style={[styles.active, { width: left + THUMB / 2, backgroundColor: theme.primary }]} />
        </View>
        <View style={[styles.thumb, { left, backgroundColor: theme.primary }]} />
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  root: { height: 48, justifyContent: 'center' },
  track: { height: TRACK, borderRadius: radius.full, overflow: 'hidden' },
  active: { height: TRACK },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
})
