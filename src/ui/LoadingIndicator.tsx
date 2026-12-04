import { useEffect } from 'react'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useTheme } from './theme'

/**
 * M3 Expressive loading indicator: a shape that rotates while it morphs between a soft square
 * and a circle, on an active-indicator container.
 */
export function LoadingIndicator({ size = 48, label = 'Cargando' }: { size?: number; label?: string }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const t = useSharedValue(0)

  useEffect(() => {
    if (reduceMotion) return
    t.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.cubic) }), -1, false))
    return () => cancelAnimation(t)
  }, [reduceMotion, t])

  const inner = size * 0.6
  const shape = useAnimatedStyle(() => {
    const p = t.get()
    const morph = Math.abs(Math.sin(p * Math.PI * 2))
    return {
      borderRadius: inner * (0.28 + 0.22 * morph),
      transform: [{ rotate: `${p * 360}deg` }, { scale: 0.9 + 0.1 * morph }],
    }
  })

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: theme.primaryContainer,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View style={[{ width: inner, height: inner, backgroundColor: theme.primary }, shape]} />
    </Animated.View>
  )
}
