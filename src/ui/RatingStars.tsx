import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated'
import { haptic } from './haptics'
import { Icon } from './Icon'
import { PressableScale } from './PressableScale'
import { scalePulse } from './motion'
import { useTheme } from './theme'

const STARS = [1, 2, 3, 4, 5] as const

type Props = {
  value: number | null
  /** Omit for a read-only display. Tapping the current value clears the rating. */
  onChange?: (value: number | null) => void
  size?: number
}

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
            color={value !== null && star <= value ? theme.primary : theme.outlineVariant}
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
  const scale = useSharedValue(1)
  const reduceMotion = useReducedMotion()
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${star} ${star === 1 ? 'estrella' : 'estrellas'}`}
      accessibilityState={{ selected: active }}
      pressedScale={0.85}
      onPress={() => {
        haptic.confirm()
        if (!reduceMotion) scale.set(scalePulse(0.3))
        onPress()
      }}
      style={[styles.target, { width: size + 24, height: size + 24 }]}
    >
      <Animated.View style={pulse}>
        <Icon name="star" size={size} filled={active} color={active ? theme.primary : theme.onSurfaceVariant} />
      </Animated.View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  target: { alignItems: 'center', justifyContent: 'center', minWidth: 48, minHeight: 48 },
})
