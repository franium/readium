import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated'
import { haptic } from './haptics'
import { Icon } from './Icon'
import { PressableScale } from './PressableScale'
import { scalePulse } from './motion'
import { motion, useTheme } from './theme'

/** Delay between stars when a rating fills in, so the row reads left to right. */
const CASCADE = 45

const STARS = [1, 2, 3, 4, 5] as const

type Props = {
  value: number | null
  /** Omit for a read-only display. Tapping the current value clears the rating. */
  onChange?: (value: number | null) => void
  size?: number
}

/** The reader's own rating, in terracotta: ratings from elsewhere stay green. */
export function RatingStars({ value, onChange, size = 24 }: Props) {
  const theme = useTheme()

  if (!onChange) {
    return (
      <View
        accessible
        accessibilityLabel={value ? `${value} de 5 estrellas` : 'Sin puntuar'}
        style={[styles.row, { gap: 2 }]}
      >
        {STARS.map((star) => (
          <Icon
            key={star}
            name="star"
            size={size}
            filled={value !== null && star <= value}
            color={value !== null && star <= value ? theme.accent : theme.outline}
          />
        ))}
      </View>
    )
  }

  return (
    <View accessibilityLabel="Puntuación" style={styles.row}>
      {STARS.map((star) => (
        <Star
          key={star}
          star={star}
          size={size}
          active={value !== null && star <= value}
          onPress={() => onChange(star === value ? null : star)}
        />
      ))}
    </View>
  )
}

function Star({ star, size, active, onPress }: { star: number; size: number; active: boolean; onPress: () => void }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const scale = useSharedValue(1)
  // The filled glyph grows out of the outline instead of swapping in.
  const fill = useSharedValue(active ? 1 : 0)
  const wasActive = useRef(active)

  useEffect(() => {
    if (wasActive.current === active) return
    wasActive.current = active
    if (reduceMotion) {
      fill.set(active ? 1 : 0)
      return
    }
    const delay = active ? (star - 1) * CASCADE : 0
    fill.set(withDelay(delay, withSpring(active ? 1 : 0, active ? motion.fastSpatial : motion.fastEffects)))
    if (active) scale.set(withDelay(delay, scalePulse(0.22)))
  }, [active, star, reduceMotion, fill, scale])

  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  const filled = useAnimatedStyle(() => ({
    opacity: Math.min(1, fill.get() * 2),
    transform: [{ scale: 0.4 + 0.6 * fill.get() }],
  }))

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${star} ${star === 1 ? 'estrella' : 'estrellas'}`}
      accessibilityState={{ selected: active }}
      pressedScale={0.85}
      onPress={() => {
        haptic.confirm()
        onPress()
      }}
      style={[styles.target, { width: size + 24, height: size + 24 }]}
    >
      <Animated.View style={pulse}>
        <Icon name="star" size={size} color={theme.onSurfaceVariant} />
        <Animated.View style={[StyleSheet.absoluteFill, filled]}>
          <Icon name="star" size={size} filled color={theme.accent} />
        </Animated.View>
      </Animated.View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  target: { alignItems: 'center', justifyContent: 'center', minWidth: 48, minHeight: 48 },
})
