import { useEffect, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { Appear } from './Appear'
import { Cookie } from './Cookie'
import { Icon, type IconName } from './Icon'
import { enterUp } from './motion'
import { Text } from './Text'
import { motion, spacing, useTheme } from './theme'

const BADGE = 112
type Props = {
  icon: IconName
  title: string
  body?: string
  action?: ReactNode
}

export function EmptyState({ icon, title, body, action }: Props) {
  const theme = useTheme()
  return (
    <Appear entering={enterUp()} style={styles.root}>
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
    </Appear>
  )
}

/** The shape pops in, then turns slowly behind an upright icon. */
function Badge({ icon }: { icon: IconName }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const scale = useSharedValue(reduceMotion ? 1 : 0.6)

  useEffect(() => {
    if (!reduceMotion) scale.set(withSpring(1, motion.defaultSpatial))
  }, [reduceMotion, scale])

  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))

  return (
    <Animated.View style={[styles.badge, pop]}>
      <Cookie size={BADGE} color={theme.primaryContainer} />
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
