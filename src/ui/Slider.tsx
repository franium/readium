import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native'
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { haptic } from './haptics'
import { valueAtPosition, wavePath } from './slider-math'
import { Text } from './Text'
import { motion, radius, useTheme } from './theme'

const HEIGHT = 44
const STROKE = 4
const WAVELENGTH = 24
const AMPLITUDE = 3
const WAVE_BOX = AMPLITUDE * 2 + STROKE + 2
const THUMB = 20
const GAP = 4
const STEP_RATIO = 0.05
const BUBBLE_SPAN = 200
/** One wavelength of travel; slow enough to read as calm, not busy. */
const WAVE_PERIOD_MS = 2400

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
 * Wavy slider in the Android 16 style (media seek bar, M3 Expressive wavy progress): the covered
 * part is a gently travelling wave, the rest a thin flat line with a stop dot, and a round thumb
 * between them. The wave holds still at the end and under reduced motion. Tap or drag; commits
 * on release.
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

  const reduceMotion = useReducedMotion()
  const phase = useSharedValue(0)
  const travel = Math.max(0, width - THUMB)
  const toValue = (x: number) => valueAtPosition(x - THUMB / 2, travel, max)
  const done = max > 0 && value >= max

  useEffect(() => {
    if (reduceMotion || done) {
      cancelAnimation(phase)
      phase.set(withTiming(0, { duration: 200 }))
      return
    }
    phase.set(0)
    phase.set(withRepeat(withTiming(-WAVELENGTH, { duration: WAVE_PERIOD_MS, easing: Easing.linear }), -1, false))
    return () => cancelAnimation(phase)
  }, [done, phase, reduceMotion])

  const preview = (x: number) => {
    const next = toValue(x)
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
    const next = x === null ? dragValue : toValue(x)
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

  const activeStyle = useAnimatedStyle(() => ({ width: Math.max(0, ratio.get() * travel - GAP) }))
  const waveStyle = useAnimatedStyle(() => ({ transform: [{ translateX: phase.get() }] }))
  const inactiveStyle = useAnimatedStyle(() => ({ width: Math.max(0, (1 - ratio.get()) * travel - GAP) }))
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: ratio.get() * travel }, { scale: 1 + pressed.get() * 0.2 }],
  }))
  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: pressed.get(),
    transform: [{ translateX: ratio.get() * travel + THUMB / 2 - BUBBLE_SPAN / 2 }, { translateY: (1 - pressed.get()) * 8 }, { scale: 0.8 + pressed.get() * 0.2 }],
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
        <Animated.View style={[styles.waveClip, activeStyle]}>
          <Animated.View style={waveStyle}>
            <Svg width={width + WAVELENGTH} height={WAVE_BOX}>
              <Path
                d={wavePath(width + WAVELENGTH, WAVELENGTH, AMPLITUDE, WAVE_BOX / 2)}
                stroke={active}
                strokeWidth={STROKE}
                strokeLinecap="round"
                fill="none"
              />
            </Svg>
          </Animated.View>
        </Animated.View>
        <Animated.View style={[styles.line, inactiveStyle, { backgroundColor: trackColor ?? theme.secondaryContainer }]}>
          <View style={[styles.stop, { backgroundColor: active }]} />
        </Animated.View>
        <Animated.View style={[styles.thumb, thumbStyle, { backgroundColor: active }]} />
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
  root: { height: HEIGHT, justifyContent: 'center' },
  waveClip: { position: 'absolute', left: 0, height: WAVE_BOX, overflow: 'hidden', borderRadius: STROKE / 2 },
  line: { position: 'absolute', right: 0, height: STROKE, borderRadius: STROKE / 2, alignItems: 'flex-end' },
  stop: { width: STROKE, height: STROKE, borderRadius: STROKE / 2 },
  thumb: { position: 'absolute', left: 0, width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
  bubbleAnchor: { position: 'absolute', left: 0, bottom: HEIGHT + 4, width: BUBBLE_SPAN, alignItems: 'center' },
  bubble: { paddingHorizontal: 12, minHeight: 36, borderRadius: radius.full, justifyContent: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
})
