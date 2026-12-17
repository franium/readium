import * as Sharing from 'expo-sharing'
import { useRef, useState, type ComponentRef } from 'react'
import { PixelRatio, StyleSheet, View } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions } from '@/ui/Dialog'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { Wordmark } from '@/ui/Wordmark'
import type { YearSummary } from './year'

const NUMBER_FORMAT = new Intl.NumberFormat('es-ES', { useGrouping: true })
/** On screen, in dp; the picture comes out at 1080 × 1350, which chats and social networks show whole. */
const WIDTH = 264
const HEIGHT = WIDTH * 1.25
const PICTURE_WIDTH = 1080

/** Shows the year as a picture before it is shared. Only figures and titles: nothing private is in it. */
export function YearShareSheet({ year, summary, onClose }: { year: number; summary: YearSummary; onClose: () => void }) {
  const card = useRef<ComponentRef<typeof View>>(null)
  const showSnackbar = useSnackbar()
  const [busy, setBusy] = useState(false)

  const share = async () => {
    if (busy) return
    setBusy(true)
    try {
      const width = PICTURE_WIDTH / PixelRatio.get()
      const uri = await captureRef(card, { format: 'png', result: 'tmpfile', width, height: width * 1.25 })
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `Compartir tu ${year}` })
      onClose()
    } catch (error) {
      if (__DEV__) console.warn('Sharing the year failed:', error)
      onClose()
      showSnackbar('No se pudo crear la imagen. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {(leave) => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            Comparte tu {year}
          </Text>
          <View style={styles.preview}>
            <View style={styles.rounded}>
              <View ref={card} collapsable={false}>
                <YearCard year={year} summary={summary} />
              </View>
            </View>
          </View>
          <View style={dialogActions}>
            <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
            <Button label="Compartir" onPress={share} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

/** Its text does not follow the system size: it is a picture of a fixed size. */
function YearCard({ year, summary: { finished, pages, favourites, longestStreak } }: { year: number; summary: YearSummary }) {
  const theme = useTheme()
  const ink = theme.onPrimaryContainer
  const best = favourites[0]
  return (
    <View
      accessible
      accessibilityLabel={`Imagen con tu ${year}: ${finished} libros y ${NUMBER_FORMAT.format(pages)} páginas`}
      style={[styles.card, { backgroundColor: theme.primaryContainer }]}
    >
      <Text variant="labelLarge" color={ink} allowFontScaling={false}>
        Mi {year} en libros
      </Text>
      <View>
        <Text variant="displayMedium" color={ink} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit>
          {finished} {finished === 1 ? 'libro' : 'libros'}
        </Text>
        {pages > 0 ? (
          <Text variant="titleLarge" color={ink} allowFontScaling={false}>
            {NUMBER_FORMAT.format(pages)} {pages === 1 ? 'página' : 'páginas'}
          </Text>
        ) : null}
        {longestStreak > 1 ? (
          <Text variant="bodyMedium" color={ink} allowFontScaling={false}>
            {longestStreak} días seguidos leyendo
          </Text>
        ) : null}
      </View>
      <View>
        {best ? (
          <>
            <Text variant="labelMedium" color={ink} allowFontScaling={false}>
              Mi favorito
            </Text>
            <Text variant="titleLarge" color={ink} allowFontScaling={false} numberOfLines={2}>
              {best.title}
            </Text>
          </>
        ) : null}
        <Text variant="titleLarge" emphasized color={ink} allowFontScaling={false} style={styles.mark}>
          <Wordmark />
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center' },
  // Around the picture, not in it: its corners would come out transparent.
  rounded: { borderRadius: radius.card, overflow: 'hidden' },
  card: { width: WIDTH, height: HEIGHT, padding: spacing.xl, justifyContent: 'space-between' },
  mark: { paddingTop: spacing.md },
})
