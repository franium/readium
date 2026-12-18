import { useEffect } from 'react'
import { StyleSheet } from 'react-native'
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { Icon } from './Icon'
import { motion, useTheme } from './theme'

const THUMB = 24
const THUMB_OFF = 16
const BORDER = 2
const TRAVEL = 20

/** The Material 3 switch: the thumb grows as it crosses and carries a tick when on. The row around it is the control. */
export function Switch({ value }: { value: boolean }) {
  const theme = useTheme()
  const position = useSharedValue(value ? 1 : 0)
  const colour = useSharedValue(value ? 1 : 0)

  useEffect(() => {
    position.set(withSpring(value ? 1 : 0, motion.fastSpatial))
    colour.set(withSpring(value ? 1 : 0, motion.fastEffects))
  }, [value, position, colour])

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(colour.get(), [0, 1], [theme.surfaceContainerHighest, theme.primary]),
    borderColor: interpolateColor(colour.get(), [0, 1], [theme.outline, theme.primary]),
  }))
  const thumb = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(colour.get(), [0, 1], [theme.outline, theme.onPrimary]),
    transform: [
      { translateX: position.get() * TRAVEL },
      { scale: (THUMB_OFF + (THUMB - THUMB_OFF) * position.get()) / THUMB },
    ],
  }))

  return (
    <Animated.View style={[styles.track, track]}>
      <Animated.View style={[styles.thumb, thumb]}>{value ? <Icon name="check" size={16} color={theme.primary} /> : null}</Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  track: { width: 52, height: 32, borderRadius: 16, borderWidth: BORDER },
  thumb: {
    // Placed inside the border: 4dp from the outer edge of the track.
    margin: 4 - BORDER,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
