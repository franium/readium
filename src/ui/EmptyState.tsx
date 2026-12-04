import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Icon, type IconName } from './Icon'
import { enterUp } from './motion'
import { Text } from './Text'
import { spacing, useTheme } from './theme'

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
      <View style={[styles.badge, { backgroundColor: theme.primaryContainer }]}>
        <Icon name={icon} size={36} color={theme.onPrimaryContainer} />
      </View>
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

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xxl, paddingVertical: spacing.xxl },
  badge: {
    width: 88,
    height: 88,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  center: { textAlign: 'center', maxWidth: 320 },
  action: { marginTop: spacing.md },
})
