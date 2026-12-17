import { Text as RNText, type TextProps } from 'react-native'
import { emphasizedFamily, typescale, useTheme, type TypeRole } from './theme'

type Props = TextProps & {
  variant?: TypeRole
  color?: string
  emphasized?: boolean
}

export function Text({ variant = 'bodyMedium', color, emphasized, style, ...rest }: Props) {
  const theme = useTheme()
  return (
    <RNText
      {...rest}
      style={[typescale[variant], { color: color ?? theme.onSurface }, emphasized && { fontFamily: emphasizedFamily(variant) }, style]}
    />
  )
}
