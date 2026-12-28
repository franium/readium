import { useEffect, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated'
import { Cookie } from '@/ui/Cookie'
import { motion, radius, spacing, useTheme } from '@/ui/theme'

const STAGE = 208
const TILT = -5
/** The dialog comes in first; then what it is about lands and the pieces fly from behind it. */
const LAND_DELAY = 140
const BURST_DELAY = 260
const BURST_MS = 1100

/** What is celebrated lands on a turning shape, and pieces of the palette burst out once. */
export function CelebrationStage({ color, children }: { color: string; children: ReactNode }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const shape = useSharedValue(reduceMotion ? 1 : 0.3)
  const landing = useSharedValue(reduceMotion ? 1 : 0)
  const burst = useSharedValue(0)

  useEffect(() => {
    if (reduceMotion) return
    shape.set(withSpring(1, motion.slowSpatial))
    landing.set(withDelay(LAND_DELAY, withSpring(1, motion.slowSpatial)))
    burst.set(withDelay(BURST_DELAY, withTiming(1, { duration: BURST_MS, easing: Easing.out(Easing.cubic) })))
  }, [reduceMotion, shape, landing, burst])

  const shapeStyle = useAnimatedStyle(() => ({ transform: [{ scale: shape.get() }] }))
  const landingStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, landing.get() * 3),
    transform: [
      { translateY: (1 - landing.get()) * 72 },
      { rotate: `${TILT + (1 - landing.get()) * 18}deg` },
      { scale: 0.7 + 0.3 * landing.get() },
    ],
  }))

  return (
    <View style={styles.stage} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.shape, shapeStyle]}>
        <Cookie size={STAGE} color={color} />
      </Animated.View>
      {reduceMotion
        ? null
        : PIECES.map((piece, index) => (
            <Piece
              key={index}
              {...piece}
              progress={burst}
              color={[color, theme.primary, theme.secondaryContainer][index % 3] ?? color}
            />
          ))}
      <Animated.View style={landingStyle}>{children}</Animated.View>
    </View>
  )
}

const PIECE_COUNT = 18

/** Spread evenly around it, at distances and sizes that look uneven. */
const PIECES = Array.from({ length: PIECE_COUNT }, (_, i) => ({
  angle: (i / PIECE_COUNT) * Math.PI * 2 + (i % 2) * 0.16,
  distance: 118 + ((i * 37) % 5) * 13,
  size: 8 + ((i * 5) % 3) * 3,
  long: i % 3 === 1,
}))

function Piece({
  angle,
  distance,
  size,
  long,
  color,
  progress,
}: (typeof PIECES)[number] & { color: string; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = progress.get()
    return {
      opacity: t === 0 ? 0 : Math.min(1, (1 - t) * 2.5),
      transform: [
        { translateX: Math.cos(angle) * distance * t },
        // They fall a little as they slow down.
        { translateY: Math.sin(angle) * distance * t + 36 * t * t },
        { rotate: `${angle * 57 + t * 220}deg` },
      ],
    }
  })
  return (
    <Animated.View
      style={[styles.piece, { width: size, height: long ? size * 2 : size, backgroundColor: color }, style]}
    />
  )
}

const styles = StyleSheet.create({
  stage: { width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  shape: { ...StyleSheet.absoluteFill },
  piece: { position: 'absolute', borderRadius: radius.full },
})
