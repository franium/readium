import { useRouter, type ErrorBoundaryProps } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { exportRescueCopy } from '@/transfer/rescue'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { useStoresIfReady } from './LibraryProvider'

/** Instead of a screen that failed to draw: the books are safe, and there is a way on. */
export function ScreenCrash(props: ErrorBoundaryProps) {
  const router = useRouter()
  return <CrashScreen {...props} onHome={() => router.replace('/')} />
}

/** When the app itself failed: there is no other screen to go to. */
export function AppCrash(props: ErrorBoundaryProps) {
  return <CrashScreen {...props} />
}

/** Leans on as little as it can: what it uses may be what failed. */
function CrashScreen({ error, retry, onHome }: ErrorBoundaryProps & { onHome?: () => void }) {
  const theme = useTheme()
  const stores = useStoresIfReady()
  const [exporting, setExporting] = useState<'no' | 'busy' | 'failed'>('no')

  const exportCopy = async () => {
    if (exporting === 'busy') return
    setExporting('busy')
    try {
      await exportRescueCopy(stores)
      setExporting('no')
    } catch (cause) {
      console.warn('[crash] could not export', cause)
      setExporting('failed')
    }
  }

  return (
    <ScrollView style={{ backgroundColor: theme.surface }} contentContainerStyle={styles.content}>
      <Icon name="error" size={48} color={theme.error} />
      <Text variant="headlineSmall" accessibilityRole="header" style={styles.center}>
        Algo ha fallado
      </Text>
      <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.center}>
        Esta pantalla no se ha podido mostrar. Tus libros siguen guardados en el teléfono.
      </Text>
      <View style={styles.actions}>
        <Button label="Reintentar" icon="replay" size="large" onPress={() => void retry()} />
        {onHome ? <Button label="Ir a Inicio" icon="home" variant="tonal" onPress={onHome} /> : null}
        <Button label={exporting === 'busy' ? 'Preparando la copia…' : 'Exportar una copia'} icon="save" variant="text" onPress={() => void exportCopy()} />
      </View>
      {exporting === 'failed' ? (
        <Text variant="bodyMedium" color={theme.error} accessibilityLiveRegion="polite" style={styles.center}>
          No se pudo exportar. Cierra la app y vuelve a abrirla.
        </Text>
      ) : null}
      <View style={[styles.detail, { backgroundColor: theme.surfaceContainerLow }]}>
        <Text variant="labelMedium" color={theme.onSurfaceVariant}>
          Detalle, por si quieres avisar del fallo
        </Text>
        <Text variant="bodySmall" color={theme.onSurfaceVariant} selectable numberOfLines={6}>
          {error.message || error.name}
        </Text>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  center: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: spacing.sm },
  detail: { alignSelf: 'stretch', gap: spacing.xs, padding: spacing.lg, borderRadius: radius.lg },
})
