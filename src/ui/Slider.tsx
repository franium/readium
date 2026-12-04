import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { haptic } from './haptics'
import { valueAtPosition } from './slider-math'
import { Text } from './Text'
import { motion, radius, useTheme } from './theme'

const TRACK = 16
const HANDLE_WIDTH = 4
const HANDLE_HEIGHT = 44
const HANDLE_GAP = 6
const STEP_RATIO = 0.05
const BUBBLE_SPAN = 200

type Props = {
  value: number
  max: number
  accessibilityLabel: string
  /** Text read by screen readers and shown in the bubble while dragging. */
  formatValue: (value: number) => string
  /** Called on every whole-value change while dragging. */
  onPreview?: (value: number | null) => void
  /** Called once, when the finger lifts or a step is taken. */
  onChange: (value: number) => void
  activeColor?: string
  trackColor?: string
  style?: StyleProp<ViewStyle>
}

/**
 * M3 Expressive slider: thick rounded track split by a vertical handle with gaps on both
 * sides, stop dot at the end and a value bubble while dragging. Tap or drag; commits on release.
 */
export function Slider({
  value,
  max,
  accessibilityLabel,
  formatValue,
  onPreview,
  onChange,
  activeColor,
  trackColor,
  style,
}: Props) {
  const theme = useTheme()
  const active = activeColor ?? theme.primary
  const [width, setWidth] = useState(0)
  const [dragValue, setDragValue] = useState<number | null>(null)
  const lastTick = useRef(-1)
  const ratio = useSharedValue(max > 0 ? value / max : 0)
  const pressed = useSharedValue(0)

  // Follow outside changes (dialog, another screen) when not dragging.
  useEffect(() => {
    if (dragValue === null) ratio.set(withSpring(max > 0 ? value / max : 0, motion.defaultSpatial))
  }, [dragValue, max, ratio, value])

  const preview = (x: number) => {
    const next = valueAtPosition(x, width, max)
    ratio.set(max > 0 ? next / max : 0)
    // A light tick every 10 % gives the drag a texture without buzzing on every page.
    const tick = Math.floor((next / Math.max(1, max)) * 10)
    if (tick !== lastTick.current) {
      lastTick.current = tick
      haptic.tick()
    }
    setDragValue(next)
    onPreview?.(next)
  }

  const commit = (x: number | null) => {
    const next = x === null ? dragValue : valueAtPosition(x, width, max)
    pressed.set(withSpring(0, motion.fastEffects))
    setDragValue(null)
    onPreview?.(null)
    lastTick.current = -1
    if (next !== null && next !== value) onChange(next)
  }

  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onActivate: (event) => {
      pressed.set(withSpring(1, motion.fastEffects))
      preview(event.x)
    },
    onUpdate: (event) => preview(event.x),
    onDeactivate: (event) => commit(event.canceled ? null : event.x),
  })

  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (event) => {
      if (event.canceled) return
      haptic.tick()
      commit(event.x)
    },
  })

  const gesture = useExclusiveGestures(pan, tap)

  const activeStyle = useAnimatedStyle(() => ({
    width: Math.max(0, ratio.get() * width - HANDLE_GAP - HANDLE_WIDTH / 2),
  }))
  const inactiveStyle = useAnimatedStyle(() => ({
    width: Math.max(0, (1 - ratio.get()) * width - HANDLE_GAP - HANDLE_WIDTH / 2),
  }))
  const handleStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: ratio.get() * width - HANDLE_WIDTH / 2 }, { scaleX: 1 - pressed.get() * 0.5 }],
  }))
  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: pressed.get(),
    transform: [{ translateX: ratio.get() * width - BUBBLE_SPAN / 2 }, { translateY: (1 - pressed.get()) * 8 }, { scale: 0.8 + pressed.get() * 0.2 }],
  }))

  const step = Math.max(1, Math.round(max * STEP_RATIO))
  const shown = dragValue ?? value

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ min: 0, max, now: shown, text: formatValue(shown) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const delta = event.nativeEvent.actionName === 'increment' ? step : -step
          onChange(Math.min(max, Math.max(0, value + delta)))
        }}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        style={[styles.root, style]}
      >
        <Animated.View style={[styles.track, styles.left, activeStyle, { backgroundColor: active }]} />
        <Animated.View style={[styles.track, styles.right, inactiveStyle, { backgroundColor: trackColor ?? theme.secondaryContainer }]}>
          <View style={[styles.stop, { backgroundColor: active }]} />
        </Animated.View>
        <Animated.View style={[styles.handle, handleStyle, { backgroundColor: active }]} />
        <Animated.View pointerEvents="none" style={[styles.bubbleAnchor, bubbleStyle]}>
          <View style={[styles.bubble, { backgroundColor: theme.inverseSurface }]}>
            <Text variant="labelLarge" color={theme.inverseOnSurface} style={styles.tabular}>
              {formatValue(shown)}
            </Text>
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  root: { height: HANDLE_HEIGHT, justifyContent: 'center' },
  track: { position: 'absolute', height: TRACK },
  left: { left: 0, borderTopLeftRadius: radius.full, borderBottomLeftRadius: radius.full, borderRadius: 4 },
  right: {
    right: 0,
    borderRadius: 4,
    borderTopRightRadius: radius.full,
    borderBottomRightRadius: radius.full,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: (TRACK - 4) / 2,
  },
  stop: { width: 4, height: 4, borderRadius: 2 },
  handle: { position: 'absolute', left: 0, width: HANDLE_WIDTH, height: HANDLE_HEIGHT, borderRadius: 2 },
  bubbleAnchor: { position: 'absolute', left: 0, bottom: HANDLE_HEIGHT + 4, width: BUBBLE_SPAN, alignItems: 'center' },
  bubble: { paddingHorizontal: 12, minHeight: 36, borderRadius: radius.full, justifyContent: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
})
