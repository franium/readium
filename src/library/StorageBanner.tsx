import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { useStorageStatus } from './LibraryProvider'

const MESSAGE = {
  'write-failed': 'No se pudieron guardar tus últimos cambios. Si cierras la app ahora, se perderán.',
  'memory-only': 'No se puede abrir la biblioteca del teléfono. Lo que hagas ahora no se guardará al cerrar la app.',
} as const

/** Stays visible while changes are not reaching storage: losing them silently is worse than a banner. */
export function StorageBanner() {
  const theme = useTheme()
  const { status, retry } = useStorageStatus()
  const [retrying, setRetrying] = useState(false)
  if (status === 'ok') return null

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[
        styles.banner,
        { backgroundColor: theme.surfaceContainerHighest, paddingBottom: status === 'write-failed' ? spacing.xs : spacing.md },
      ]}
    >
      <View style={styles.row}>
        <Icon name="error" color={theme.error} />
        <Text variant="bodyMedium" style={styles.text}>
          {MESSAGE[status]}
        </Text>
      </View>
      {status === 'write-failed' ? (
        <Button
          label={retrying ? 'Guardando…' : 'Reintentar'}
          variant="text"
          style={styles.action}
          onPress={() => {
            if (retrying) return
            setRetrying(true)
            void retry().finally(() => setRetrying(false))
          }}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: spacing.gutter,
    marginBottom: spacing.sm,
    borderRadius: radius.card,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.xs,
  },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  text: { flex: 1 },
  action: { alignSelf: 'flex-end' },
})
