import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Icon, type IconName } from './Icon'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

type Variant = 'filled' | 'tonal' | 'text' | 'outlined'

type Props = {
  label: string
  onPress: () => void
  variant?: Variant
  icon?: IconName
  /** After the label: an arrow, for a button that leads to another page. */
  trailingIcon?: IconName
  /** `small` is 40dp tall, with the touch target still at 48. */
  size?: 'small' | 'medium' | 'large'
  style?: StyleProp<ViewStyle>
  /** What a screen reader says, when the label alone does not tell. */
  accessibilityLabel?: string
  accessibilityHint?: string
  disabled?: boolean
}

/** M3 Expressive button: full-pill shape, 48dp minimum target, squares while pressed. */
export function Button({ label, onPress, variant = 'filled', icon, trailingIcon, size = 'medium', style, accessibilityLabel, accessibilityHint, disabled }: Props) {
  const theme = useTheme()
  const palette = {
    filled: { bg: theme.primary, fg: theme.onPrimary, border: 'transparent', ripple: theme.rippleOnColor },
    tonal: { bg: theme.tonal, fg: theme.onTonal, border: 'transparent', ripple: theme.ripple },
    outlined: { bg: 'transparent', fg: theme.onSurfaceVariant, border: theme.outlineVariant, ripple: theme.ripple },
    text: { bg: 'transparent', fg: theme.primary, border: 'transparent', ripple: theme.ripple },
  }[variant]
  const large = size === 'large'
  // M3 disabled: the container at 12% of the text colour and the label at 38%, so that it does not look pressed.
  const fg = disabled ? theme.onSurface : palette.fg
  const solid = variant === 'filled' || variant === 'tonal'

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={size === 'small' ? { top: 4, bottom: 4 } : undefined}
      haptic
      pressedScale={1}
      pressedRadius={large ? radius.lg : radius.md}
      rippleColor={palette.ripple}
      style={[
        styles.base,
        size === 'small' && styles.small,
        large && styles.large,
        { backgroundColor: palette.bg, borderColor: palette.border },
        variant === 'text' && styles.textVariant,
        disabled && solid && { backgroundColor: `${theme.onSurface}1F` },
        style,
      ]}
    >
      <View style={[styles.content, disabled && styles.disabled]}>
        {icon ? <Icon name={icon} size={large ? 24 : 20} color={fg} /> : null}
        <Text variant={large ? 'titleMedium' : 'labelLarge'} color={fg} style={styles.label}>
          {label}
        </Text>
        {trailingIcon ? <Icon name={trailingIcon} size={large ? 24 : 20} color={fg} /> : null}
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  disabled: { opacity: 0.38 },
  small: { minHeight: 40 },
  large: { minHeight: 56, paddingHorizontal: 28 },
  textVariant: { paddingHorizontal: spacing.md },
  // A long label, such as a book's title, wraps inside the pill.
  label: { flexShrink: 1, textAlign: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
})
