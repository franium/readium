import { StyleSheet, View } from 'react-native'
import { Icon, type IconName } from './Icon'
import { Text } from './Text'
import { spacing, tabular, useTheme } from './theme'

type Props = {
  value: string
  label: string
  /** After the label. */
  icon?: IconName
  /** In the middle of an equal share of the row, instead of at the start of the width it needs. */
  centered?: boolean
  /** What a screen reader says, when the label alone does not tell. */
  accessibilityLabel?: string
}

/** A number worth reading with what it counts under it, for a row of two or three. */
export function Figure({ value, label, icon, centered = false, accessibilityLabel }: Props) {
  const theme = useTheme()
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={[styles.root, centered && styles.centered]}>
      <Text variant="headlineSmall" emphasized color={theme.primary} numberOfLines={1} adjustsFontSizeToFit style={tabular}>
        {value}
      </Text>
      <View style={styles.label}>
        <Text variant="bodySmall" color={theme.onSurfaceVariant}>
          {label}
        </Text>
        {icon ? <Icon name={icon} size={14} filled color={theme.onSurfaceVariant} /> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  // Each takes the width its own text needs, so a long figure is not cut to a third.
  root: { flexGrow: 1, flexShrink: 1 },
  centered: { flexBasis: 0, alignItems: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
})
