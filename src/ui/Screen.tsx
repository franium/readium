import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from './Text'
import { spacing, useTheme } from './theme'

/** Edge-to-edge screen with an M3 large top app bar title. */
export function Screen({ title, children, trailing }: { title?: string; children: ReactNode; trailing?: ReactNode }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.root, { backgroundColor: theme.surface, paddingTop: insets.top }]}>
      {title ? (
        <View style={styles.header}>
          <Text variant="headlineMedium" emphasized accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {trailing}
        </View>
      ) : null}
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    // Room for a trailing icon button, so titles sit at the same height on every tab.
    minHeight: 48 + spacing.lg + spacing.md,
  },
  title: { flex: 1 },
})
