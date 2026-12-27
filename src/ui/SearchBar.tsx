import type { Ref } from 'react'
import { StyleSheet, TextInput, View, type TextInputInstance } from 'react-native'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import { radius, spacing, typescale, useTheme } from './theme'

type Props = {
  /** The text field, to focus it from outside. */
  ref?: Ref<TextInputInstance>
  value: string
  onChangeText: (value: string) => void
  placeholder: string
  /** Shows a barcode button while the field is empty. */
  onScan?: () => void
  onFocus?: () => void
  /** The container colour, where the usual one would be that of what is behind. */
  color?: string
}

/** M3 search bar: full-pill container, leading search icon, trailing clear. */
export function SearchBar({ ref, value, onChangeText, placeholder, onScan, onFocus, color }: Props) {
  const theme = useTheme()
  return (
    <View style={[styles.bar, { backgroundColor: color ?? (theme.isDark ? theme.surfaceContainer : theme.surfaceContainerHigh) }]}>
      <Icon name="search" color={theme.onSurfaceVariant} />
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.onSurfaceVariant}
        onFocus={onFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        selectionColor={theme.primary}
        cursorColor={theme.primary}
        accessibilityLabel={placeholder}
        style={[styles.input, typescale.bodyLarge, { color: theme.onSurface }]}
      />
      {value.length > 0 ? (
        <IconButton icon="close" accessibilityLabel="Borrar búsqueda" onPress={() => onChangeText('')} />
      ) : onScan ? (
        <IconButton icon="barcode_scanner" accessibilityLabel="Escanear código de barras" onPress={onScan} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 56,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    gap: spacing.md,
  },
  input: { flex: 1, minHeight: 48, paddingVertical: 0 },
})
