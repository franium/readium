import { useEffect, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { Icon, type IconName } from './Icon'
import { enterUp } from './motion'
import { Text } from './Text'
import { motion, spacing, useTheme } from './theme'

const BADGE = 112
const LOBES = 9
const LOBE_DEPTH = 0.07
const TURN_MS = 30000

/** M3 Expressive "cookie" shape: a circle with soft scalloped lobes, sampled as a polar curve. */
const COOKIE_PATH = (() => {
  const points: string[] = []
  const steps = 180
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2
    const r = 50 * (1 - LOBE_DEPTH + LOBE_DEPTH * Math.cos(LOBES * angle))
    points.push(`${(50 + r * Math.cos(angle)).toFixed(2)} ${(50 + r * Math.sin(angle)).toFixed(2)}`)
  }
  return `M${points.join('L')}Z`
})()

type Props = {
  icon: IconName
  title: string
  body?: string
  action?: ReactNode
}

export function EmptyState({ icon, title, body, action }: Props) {
  const theme = useTheme()
  return (
    <Animated.View entering={enterUp()} style={styles.root}>
      <Badge icon={icon} />
      <Text variant="titleLarge" style={styles.center}>
        {title}
      </Text>
      {body ? (
        <Text variant="bodyMedium" color={theme.onSurfaceVariant} style={styles.center}>
          {body}
        </Text>
      ) : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </Animated.View>
  )
}

/** The shape pops in, then turns slowly behind an upright icon. */
function Badge({ icon }: { icon: IconName }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const rotation = useSharedValue(0)
  const scale = useSharedValue(reduceMotion ? 1 : 0.6)

  useEffect(() => {
    if (reduceMotion) return
    scale.set(withSpring(1, motion.defaultSpatial))
    rotation.set(withDelay(200, withRepeat(withTiming(360, { duration: TURN_MS, easing: Easing.linear }), -1)))
  }, [reduceMotion, rotation, scale])

  const shape = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}deg` }] }))
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))

  return (
    <Animated.View style={[styles.badge, pop]}>
      <Animated.View style={[StyleSheet.absoluteFill, shape]}>
        <Svg width={BADGE} height={BADGE} viewBox="0 0 100 100">
          <Path d={COOKIE_PATH} fill={theme.primaryContainer} />
        </Svg>
      </Animated.View>
      <Icon name={icon} size={40} color={theme.onPrimaryContainer} />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xxl, paddingVertical: spacing.xxl },
  badge: {
    width: BADGE,
    height: BADGE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  center: { textAlign: 'center', maxWidth: 320 },
  action: { marginTop: spacing.md },
})
