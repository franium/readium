import { StyleSheet, View } from 'react-native'
import { Text } from './Text'
import { fontFamily, useTheme } from './theme'

/** A number worth reading with what it counts under it, for a row of two or three. */
export function Figure({ value, label }: { value: string; label: string }) {
  const theme = useTheme()
  return (
    <View accessible style={styles.root}>
      <Text variant="headlineSmall" color={theme.primary} style={styles.value}>
        {value}
      </Text>
      <Text variant="bodySmall" color={theme.onSurfaceVariant}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  value: { fontFamily: fontFamily.bold },
})
