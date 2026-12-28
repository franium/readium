import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated'
import { haptic } from './haptics'
import { Icon } from './Icon'
import { scalePulse } from './motion'
import { decimal, ratingAt, ratingCaption, ratingLabel, ratingText, RATING_STEP, starFill, STARS } from './rating'
import { Text } from './Text'
import { motion, spacing, useTheme } from './theme'

/** Delay between stars when a tap fills several, so the row reads left to right. */
const CASCADE = 45

type InputProps = {
  value: number | null
  onChange: (value: number | null) => void
  size?: number
  /** Colour of the caption once there is a rating, and before. */
  color?: string
  hintColor?: string
  /** For the page that turns around it: the figure over the stars, as large as it gets. */
  prominent?: boolean
}

/**
 * The reader's own rating, in terracotta (ratings from elsewhere stay green): stars to rate with,
 * and the rating in words. Slide for quarters of a star, past the start for none.
 * A tap gives whole stars; on the current rating, it clears it.
 */
export function RatingInput({ value, onChange, size = 32, color, hintColor, prominent = false }: InputProps) {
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

  const ink = shown === null ? (hintColor ?? theme.onSurfaceVariant) : (color ?? theme.primary)
  return (
    <View style={styles.input}>
      {prominent ? (
        <View style={styles.figure}>
          {shown === null ? (
            <Text variant="headlineSmall" color={ink}>
              ¿Qué te pareció?
            </Text>
          ) : (
            <Text variant="displayMedium" color={ink}>
              {decimal(shown)}
            </Text>
          )}
        </View>
      ) : null}
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Tu puntuación"
          accessibilityValue={{ text: value === null ? 'Sin puntuar' : `${ratingText(value)} estrellas` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => {
            const next = (value ?? 0) + (event.nativeEvent.actionName === 'increment' ? RATING_STEP : -RATING_STEP)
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
        variant={prominent ? 'titleMedium' : 'labelLarge'}
        color={ink}
      >
        {prominent && shown !== null ? ratingLabel(shown) : ratingCaption(shown)}
      </Text>
    </View>
  )
}

type StarProps = { star: number; size: number; target: number; fill: number; cascade: boolean }

/** What the drawing of the star leaves empty at each side of its box: a quarter is one of the star, not of the box. */
const STAR_MARGIN = 80 / 960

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
  const filled = useAnimatedStyle(() => {
    const part = Math.min(1, Math.max(0, level.get()))
    return { width: part === 0 ? 0 : size * (STAR_MARGIN + part * (1 - 2 * STAR_MARGIN)) }
  })

  return (
    <View style={[styles.target, { width: target, height: target }]}>
      <Animated.View style={pulse}>
        {/* Same colour as a full star, or a grey outline would show around it; on a part of one, that is what shows how much is missing. */}
        <Icon name="star" size={size} color={fill === 1 ? theme.accent : theme.onSurfaceVariant} />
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
  // As tall with words as with a figure, so the stars stay under the finger.
  figure: { minHeight: 58, justifyContent: 'center' },
  target: { alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
})
