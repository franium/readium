import { StyleSheet } from 'react-native'
import Animated from 'react-native-reanimated'
import { Icon, type IconName } from './Icon'
import { popIn, reflow } from './motion'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

type Props = {
  label: string
  selected: boolean
  onPress: () => void
  /** Leads the label and fills when on, instead of the check. */
  icon?: IconName
  /** `checkbox` when several can be on at once; `button` for one that leads somewhere instead. */
  role?: 'radio' | 'checkbox' | 'button'
}

/** M3 filter chip, as a pill: outlined when off, secondary container with a check when on. */
export function FilterChip({ label, selected, onPress, icon, role = 'radio' }: Props) {
  const theme = useTheme()
  return (
    <PressableScale
      accessibilityRole={role}
      accessibilityState={role === 'button' ? undefined : { checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      haptic
      layout={reflow}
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
      {icon ? (
        <Icon name={icon} size={18} filled={selected} color={selected ? theme.onSecondaryContainer : theme.onSurfaceVariant} />
      ) : selected ? (
        <Animated.View entering={popIn}>
          <Icon name="check" size={18} color={theme.onSecondaryContainer} />
        </Animated.View>
      ) : null}
      <Text variant="labelLarge" color={selected ? theme.onSecondaryContainer : theme.onSurface}>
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
    borderRadius: radius.full,
    borderWidth: 1,
    overflow: 'hidden',
  },
})
