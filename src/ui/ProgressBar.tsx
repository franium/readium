import { useEffect } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { motion, radius, useTheme } from './theme'

const HEIGHT = 8
const GAP = 4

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
}: {
  /** 0..1 */
  value: number
  label: string
  color?: string
  trackColor?: string
  style?: StyleProp<ViewStyle>
  /** Grows from empty when it appears, for a figure worth noticing (a yearly goal). */
  growIn?: boolean
}) {
  const theme = useTheme()
  const active = color ?? theme.primary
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
      style={[styles.row, style]}
    >
      {value > 0 ? <Animated.View style={[styles.segment, activeStyle, { backgroundColor: active }]} /> : null}
      {value < 1 ? (
        <Animated.View style={[styles.segment, styles.track, trackStyle, { backgroundColor: trackColor ?? theme.secondaryContainer }]}>
          <View style={[styles.stop, { backgroundColor: active }]} />
        </Animated.View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', height: HEIGHT, gap: GAP },
  segment: { height: HEIGHT, borderRadius: radius.full, minWidth: HEIGHT },
  track: { alignItems: 'flex-end', justifyContent: 'center', paddingRight: (HEIGHT - 4) / 2 },
  stop: { width: 4, height: 4, borderRadius: 2 },
})
