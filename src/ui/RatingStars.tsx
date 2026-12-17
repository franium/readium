import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated'
import { haptic } from './haptics'
import { Icon } from './Icon'
import { scalePulse } from './motion'
import { ratingAt, ratingCaption, ratingText, starFill, STARS } from './rating'
import { Text } from './Text'
import { motion, spacing, useTheme } from './theme'

/** Delay between stars when a tap fills several, so the row reads left to right. */
const CASCADE = 45

/** The reader's own rating, in terracotta: ratings from elsewhere stay green. */
export function RatingStars({ value, size = 24 }: { value: number | null; size?: number }) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={value ? `${ratingText(value)} estrellas` : 'Sin puntuar'}
      style={[styles.row, { gap: 2 }]}
    >
      {STARS.map((star) => {
        const fill = starFill(value, star)
        return (
          <View key={star}>
            <Icon name="star" size={size} color={theme.outline} />
            <View style={[styles.fill, { width: size * fill }]}>
              <Icon name="star" size={size} filled color={theme.accent} />
            </View>
          </View>
        )
      })}
    </View>
  )
}

type InputProps = {
  value: number | null
  onChange: (value: number | null) => void
  size?: number
  /** Colour of the caption once there is a rating, and before. */
  color?: string
  hintColor?: string
}

/**
 * Stars to rate with, and the rating in words. Slide for half stars, past the start for none.
 * A tap gives whole stars; on the current rating, it clears it.
 */
export function RatingInput({ value, onChange, size = 32, color, hintColor }: InputProps) {
  const theme = useTheme()
  // The rating under the finger. Undefined when not sliding: null is "no rating".
  const [sliding, setSliding] = useState<number | null | undefined>(undefined)
  const last = useRef<number | null | undefined>(undefined)
  const target = Math.max(48, size + 16)
  const width = target * STARS.length
  const shown = sliding === undefined ? value : sliding

  const preview = (x: number) => {
    const next = ratingAt(x, width)
    if (next === last.current) return
    last.current = next
    haptic.tick()
    setSliding(next)
  }

  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onActivate: (event) => {
      last.current = value
      preview(event.x)
    },
    onUpdate: (event) => preview(event.x),
    onDeactivate: (event) => {
      setSliding(undefined)
      if (event.canceled) return
      const next = ratingAt(event.x, width)
      if (next !== value) onChange(next)
    },
  })

  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (event) => {
      if (event.canceled) return
      haptic.confirm()
      const star = Math.ceil(ratingAt(event.x, width) ?? 1)
      onChange(star === value ? null : star)
    },
  })

  const gesture = useExclusiveGestures(pan, tap)

  return (
    <View style={styles.input}>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Tu puntuación"
          accessibilityValue={{ text: value === null ? 'Sin puntuar' : `${ratingText(value)} estrellas` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => {
            const next = (value ?? 0) + (event.nativeEvent.actionName === 'increment' ? 0.5 : -0.5)
            if (next <= STARS.length && next >= 0) onChange(next === 0 ? null : next)
          }}
          style={[styles.row, { width }]}
        >
          {STARS.map((star) => (
            <Star
              key={star}
              star={star}
              size={size}
              target={target}
              fill={starFill(shown, star)}
              cascade={sliding === undefined}
            />
          ))}
        </View>
      </GestureDetector>
      <Text
        variant="labelLarge"
        color={shown === null ? (hintColor ?? theme.onSurfaceVariant) : (color ?? theme.primary)}
      >
        {ratingCaption(shown)}
      </Text>
    </View>
  )
}

type StarProps = { star: number; size: number; target: number; fill: number; cascade: boolean }

/** Colour pours into the star from the left, and the star gives a small jump. */
function Star({ star, size, target, fill, cascade }: StarProps) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const scale = useSharedValue(1)
  const level = useSharedValue(fill)
  const previous = useRef(fill)

  useEffect(() => {
    if (previous.current === fill) return
    const grows = fill > previous.current
    previous.current = fill
    if (reduceMotion) {
      level.set(fill)
      return
    }
    const delay = cascade && grows ? (star - 1) * CASCADE : 0
    level.set(withDelay(delay, withSpring(fill, motion.fastEffects)))
    if (grows) scale.set(withDelay(delay, scalePulse(0.22)))
  }, [fill, cascade, star, reduceMotion, level, scale])

  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  const filled = useAnimatedStyle(() => ({ width: size * Math.min(1, Math.max(0, level.get())) }))

  return (
    <View style={[styles.target, { width: target, height: target }]}>
      <Animated.View style={pulse}>
        <Icon name="star" size={size} color={theme.onSurfaceVariant} />
        <Animated.View style={[styles.fill, filled]}>
          <Icon name="star" size={size} filled color={theme.accent} />
        </Animated.View>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  input: { alignItems: 'center', gap: spacing.xs },
  target: { alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
})
