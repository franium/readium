import { StyleSheet } from 'react-native'
import { Icon } from './Icon'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

type Props = {
  label: string
  selected: boolean
  onPress: () => void
  /** `checkbox` when several can be on at once; `button` for one that leads somewhere instead. */
  role?: 'radio' | 'checkbox' | 'button'
}

/** M3 filter chip: outlined when off, secondary container with a check when on. */
export function FilterChip({ label, selected, onPress, role = 'radio' }: Props) {
  const theme = useTheme()
  return (
    <PressableScale
      accessibilityRole={role}
      accessibilityState={role === 'button' ? undefined : { checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      haptic
      // 32dp tall by spec; the touch target still reaches 48dp.
      hitSlop={8}
      rippleColor={theme.ripple}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: theme.secondaryContainer, borderColor: theme.secondaryContainer }
          : { borderColor: theme.outlineVariant },
      ]}
    >
      {selected ? <Icon name="check" size={18} color={theme.onSecondaryContainer} /> : null}
      <Text variant="labelLarge" color={selected ? theme.onSecondaryContainer : theme.onSurfaceVariant}>
        {label}
      </Text>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    borderWidth: 1,
    overflow: 'hidden',
  },
})
