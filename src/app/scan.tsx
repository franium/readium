import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import { useRouter } from 'expo-router'
import { useRef, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { isbnFromBarcode } from '@/search/isbn'
import { searchClient } from '@/search/useBookSearch'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'

type Status = { kind: 'scanning' } | { kind: 'looking'; isbn: string }

/** Scans a book's EAN-13 barcode and opens its detail, where the user picks the shelf. */
export default function ScanScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const showSnackbar = useSnackbar()
  const [permission, requestPermission] = useCameraPermissions()
  const [status, setStatus] = useState<Status>({ kind: 'scanning' })
  // The camera reports the same code many times per second; look each one up once.
  const lastIsbn = useRef<string | null>(null)

  const close = () => (router.canGoBack() ? router.back() : router.replace('/search'))

  const onScanned = ({ data }: BarcodeScanningResult) => {
    const isbn = isbnFromBarcode(data)
    if (!isbn || isbn === lastIsbn.current) return
    lastIsbn.current = isbn
    haptic.confirm()
    setStatus({ kind: 'looking', isbn })
    searchClient
      .search(`isbn:${isbn}`)
      .then((results) => {
        const book = results[0]
        if (book) {
          router.replace({ pathname: '/book/[id]', params: { id: book.id } })
          return
        }
        showSnackbar(`No encontramos el ISBN ${isbn}. Prueba a buscarlo por título.`, {
          label: 'Añadir a mano',
          onPress: () => router.push({ pathname: '/edit-book', params: { isbn } }),
        })
        setStatus({ kind: 'scanning' })
      })
      .catch(() => {
        showSnackbar('No se pudo buscar. Revisa tu conexión.')
        lastIsbn.current = null
        setStatus({ kind: 'scanning' })
      })
  }

  const topBar = (
    <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
      <IconButton
        icon="close"
        variant={permission?.granted ? 'tonal' : 'standard'}
        accessibilityLabel="Cerrar escáner"
        onPress={close}
      />
    </View>
  )

  if (!permission) return <View style={[styles.flex, { backgroundColor: theme.surface }]} />

  if (!permission.granted) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        {topBar}
        <EmptyState
          icon="barcode_scanner"
          title="Escanea el código de barras"
          body="Readium necesita la cámara para leer el ISBN de la contraportada. Las imágenes no se guardan ni salen del teléfono."
          action={
            permission.canAskAgain ? (
              <Button label="Permitir cámara" icon="barcode_scanner" onPress={() => requestPermission()} />
            ) : (
              <Button label="Abrir ajustes" variant="tonal" onPress={() => Linking.openSettings()} />
            )
          }
        />
      </View>
    )
  }

  return (
    <View style={[styles.flex, styles.camera]}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13'] }}
        onBarcodeScanned={status.kind === 'scanning' ? onScanned : undefined}
      />
      {topBar}
      <View style={styles.frameArea} pointerEvents="none">
        <View style={[styles.frame, { borderColor: status.kind === 'looking' ? theme.primary : '#FFFFFF' }]} />
      </View>
      <View style={[styles.hint, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={[styles.hintPill, { backgroundColor: theme.inverseSurface }]}>
          {status.kind === 'looking' ? (
            <>
              <LoadingIndicator size={24} label="Buscando el libro" />
              <Text variant="labelLarge" color={theme.inverseOnSurface} accessibilityLiveRegion="polite">
                Buscando {status.isbn}…
              </Text>
            </>
          ) : (
            <Text variant="labelLarge" color={theme.inverseOnSurface}>
              Apunta al código de barras de la contraportada
            </Text>
          )}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  camera: { backgroundColor: '#000000' },
  topBar: { flexDirection: 'row', paddingHorizontal: spacing.xs },
  frameArea: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  frame: { width: '78%', aspectRatio: 2, borderWidth: 3, borderRadius: radius.card },
  hint: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: spacing.lg },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.full,
  },
})
