import { useEffect } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { motion, radius, useTheme } from './theme'

const GAP = 4
const STOP = 4

/**
 * M3 Expressive linear progress (determinate): rounded active indicator, a gap, the track and
 * a stop dot at its end. Width springs to the new value.
 */
export function ProgressBar({
  value,
  label,
  color,
  trackColor,
  style,
  growIn = false,
  height = 8,
  stop = true,
}: {
  /** 0..1 */
  value: number
  label: string
  color?: string
  trackColor?: string
  style?: StyleProp<ViewStyle>
  /** Grows from empty when it appears, for a figure worth noticing (a yearly goal). */
  growIn?: boolean
  height?: number
  /** The dot that marks the end of the track. */
  stop?: boolean
}) {
  const theme = useTheme()
  const active = color ?? theme.primary
  const segment = { height, minWidth: height }
  const progress = useSharedValue(growIn ? 0 : value)

  useEffect(() => {
    progress.set(withSpring(Math.max(0, Math.min(1, value)), motion.defaultSpatial))
  }, [progress, value])

  const activeStyle = useAnimatedStyle(() => ({ flexGrow: progress.get(), flexBasis: 0 }))
  const trackStyle = useAnimatedStyle(() => ({ flexGrow: 1 - progress.get(), flexBasis: 0 }))

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={[styles.row, { height }, style]}
    >
      {value > 0 ? <Animated.View style={[styles.segment, segment, activeStyle, { backgroundColor: active }]} /> : null}
      {value < 1 ? (
        <Animated.View style={[styles.segment, styles.track, segment, { paddingRight: (height - STOP) / 2 }, trackStyle, { backgroundColor: trackColor ?? theme.tonal }]}>
          {stop ? <View style={[styles.stop, { backgroundColor: active }]} /> : null}
        </Animated.View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GAP },
  segment: { borderRadius: radius.full },
  track: { alignItems: 'flex-end', justifyContent: 'center' },
  stop: { width: STOP, height: STOP, borderRadius: STOP / 2 },
})
