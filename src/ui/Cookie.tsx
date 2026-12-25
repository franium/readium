import { useEffect } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'

const LOBES = 9
const LOBE_DEPTH = 0.07
const TURN_MS = 30000

/** M3 Expressive "cookie" shape: a circle with soft scalloped lobes, sampled as a polar curve. */
export const COOKIE_PATH = (() => {
  const points: string[] = []
  const steps = 180
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2
    const r = 50 * (1 - LOBE_DEPTH + LOBE_DEPTH * Math.cos(LOBES * angle))
    points.push(`${(50 + r * Math.cos(angle)).toFixed(2)} ${(50 + r * Math.sin(angle)).toFixed(2)}`)
  }
  return `M${points.join('L')}Z`
})()

/** A slowly turning shape that fills its parent, to set something on. */
export function Cookie({ size, color }: { size: number; color: string }) {
  const reduceMotion = useReducedMotion()
  const rotation = useSharedValue(0)
  useEffect(() => {
    if (reduceMotion) return
    rotation.set(withDelay(200, withRepeat(withTiming(360, { duration: TURN_MS, easing: Easing.linear }), -1)))
  }, [reduceMotion, rotation])
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}deg` }] }))
  return (
    <Animated.View style={[StyleSheet.absoluteFill, turn]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Path d={COOKIE_PATH} fill={color} />
      </Svg>
    </Animated.View>
  )
}
