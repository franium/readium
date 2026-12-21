import { StyleSheet } from 'react-native'
import { Icon, type IconName } from './Icon'
import { PressableScale } from './PressableScale'
import { radius, useTheme } from './theme'

type Props = {
  icon: IconName
  accessibilityLabel: string
  onPress: () => void
  /** `surface` stands on its own over an image; `soft` is a quiet circle on the page. */
  variant?: 'standard' | 'soft' | 'tonal' | 'filled' | 'surface'
  filled?: boolean
  color?: string
  disabled?: boolean
}

/** M3 icon button, 48dp target, round. */
export function IconButton({ icon, accessibilityLabel, onPress, variant = 'standard', filled, color, disabled }: Props) {
  const theme = useTheme()
  const palette = {
    standard: { bg: 'transparent', fg: theme.onSurfaceVariant, ripple: theme.ripple },
    soft: { bg: theme.surfaceContainerLow, fg: theme.onSurface, ripple: theme.ripple },
    tonal: { bg: theme.tonal, fg: theme.onTonal, ripple: theme.ripple },
    filled: { bg: theme.primary, fg: theme.onPrimary, ripple: theme.rippleOnColor },
    surface: { bg: theme.overImage, fg: theme.onSurface, ripple: theme.ripple },
  }[variant]
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      haptic
      pressedScale={1}
      pressedRadius={radius.md}
      rippleColor={palette.ripple}
      style={[styles.button, { backgroundColor: palette.bg }, disabled && styles.disabled]}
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
  disabled: { opacity: 0.38 },
})
