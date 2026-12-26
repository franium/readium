import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

type Props = {
  title: string
  /** How many things it holds, beside the title. */
  count?: number
  /** On the title's row, at its right: a figure or a text button. */
  trailing?: ReactNode
  children?: ReactNode
  /** Sage instead of sand, for the card that leads the page. */
  highlighted?: boolean
}

/** A titled card that groups the content of a page. */
export function Section({ title, count, trailing, children, highlighted = false }: Props) {
  const theme = useTheme()
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: highlighted ? theme.primaryContainer : theme.surfaceContainerLow },
        children ? styles.withContent : null,
        highlighted && styles.highlighted,
      ]}
    >
      <View style={styles.header}>
        <View style={styles.title}>
          <Text variant={highlighted ? 'titleLarge' : 'titleMedium'} accessibilityRole="header" color={highlighted ? theme.onPrimaryContainer : theme.onSurface} style={styles.shrink}>
            {title}
          </Text>
          {count === undefined ? null : (
            <View style={[styles.count, { backgroundColor: theme.surfaceContainerHighest }]}>
              <Text variant="labelMedium">{count}</Text>
            </View>
          )}
        </View>
        {trailing}
      </View>
      {children}
    </View>
  )
}

/** For a text button as `trailing`: its label ends where the content does. */
export const sectionAction = { marginRight: -spacing.md } as const

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, gap: spacing.xs },
  title: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  count: { minWidth: 24, height: 24, paddingHorizontal: spacing.sm, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  withContent: { paddingBottom: spacing.lg },
  highlighted: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.gutter },
  // Large system text sends the trailing part to its own line instead of squeezing it.
  header: {
    minHeight: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    // Wrapped lines sit at the top otherwise, even when there is only one.
    alignContent: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.md,
  },
})
