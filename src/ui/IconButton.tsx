import { StyleSheet } from 'react-native'
import { Icon, type IconName } from './Icon'
import { PressableScale } from './PressableScale'
import { radius, useTheme } from './theme'

type Props = {
  icon: IconName
  accessibilityLabel: string
  onPress: () => void
  variant?: 'standard' | 'tonal' | 'filled'
  filled?: boolean
  color?: string
}

/** M3 icon button, 48dp target, round. */
export function IconButton({ icon, accessibilityLabel, onPress, variant = 'standard', filled, color }: Props) {
  const theme = useTheme()
  const palette = {
    standard: { bg: 'transparent', fg: theme.onSurfaceVariant, ripple: theme.ripple },
    tonal: { bg: theme.secondaryContainer, fg: theme.onSecondaryContainer, ripple: theme.ripple },
    filled: { bg: theme.primary, fg: theme.onPrimary, ripple: theme.rippleOnColor },
  }[variant]
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      haptic
      pressedScale={1}
      pressedRadius={radius.md}
      rippleColor={palette.ripple}
      style={[styles.button, { backgroundColor: palette.bg }]}
    >
      <Icon name={icon} filled={filled} color={color ?? palette.fg} />
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
})
