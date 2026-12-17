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
  size?: 'medium' | 'large'
  style?: StyleProp<ViewStyle>
  accessibilityHint?: string
}

/** M3 Expressive button: full-pill shape, 48dp minimum target, squares while pressed. */
export function Button({ label, onPress, variant = 'filled', icon, size = 'medium', style, accessibilityHint }: Props) {
  const theme = useTheme()
  const palette = {
    filled: { bg: theme.primary, fg: theme.onPrimary, border: 'transparent', ripple: theme.rippleOnColor },
    tonal: { bg: theme.secondaryContainer, fg: theme.onSecondaryContainer, border: 'transparent', ripple: theme.ripple },
    outlined: { bg: 'transparent', fg: theme.onSurfaceVariant, border: theme.outlineVariant, ripple: theme.ripple },
    text: { bg: 'transparent', fg: theme.primary, border: 'transparent', ripple: theme.ripple },
  }[variant]
  const large = size === 'large'

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      haptic
      pressedScale={1}
      pressedRadius={large ? radius.lg : radius.md}
      rippleColor={palette.ripple}
      style={[
        styles.base,
        large && styles.large,
        { backgroundColor: palette.bg, borderColor: palette.border },
        variant === 'text' && styles.textVariant,
        style,
      ]}
    >
      <View style={styles.content}>
        {icon ? <Icon name={icon} size={large ? 24 : 20} color={palette.fg} /> : null}
        <Text variant={large ? 'titleMedium' : 'labelLarge'} color={palette.fg}>
          {label}
        </Text>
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
  large: { minHeight: 56, paddingHorizontal: 28 },
  textVariant: { paddingHorizontal: spacing.md },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
})
