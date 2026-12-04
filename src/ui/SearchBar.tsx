import { StyleSheet, TextInput, View } from 'react-native'
import { Icon } from './Icon'
import { IconButton } from './IconButton'
import { radius, spacing, typescale, useTheme } from './theme'

type Props = {
  value: string
  onChangeText: (value: string) => void
  placeholder: string
  autoFocus?: boolean
}

/** M3 search bar: full-pill container on surfaceContainerHigh, leading search icon, trailing clear. */
export function SearchBar({ value, onChangeText, placeholder, autoFocus }: Props) {
  const theme = useTheme()
  return (
    <View style={[styles.bar, { backgroundColor: theme.surfaceContainerHigh }]}>
      <Icon name="search" color={theme.onSurfaceVariant} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.onSurfaceVariant}
        autoFocus={autoFocus}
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
