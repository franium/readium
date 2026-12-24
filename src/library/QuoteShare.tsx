import * as Sharing from 'expo-sharing'
import { useRef, useState, type ComponentRef } from 'react'
import { PixelRatio, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions } from '@/ui/Dialog'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { fontFamily, radius, spacing, useTheme } from '@/ui/theme'
import { Wordmark } from '@/ui/Wordmark'
import { authorsLine, type Book, type Quote } from './book'
import { quoteText } from './quotes'
import { titleInSeries } from './series'
import { SharedCover } from './YearShare'

/** On screen, in dp; the picture comes out at 1080 × 1350, like the year's, or taller for a long passage. */
const WIDTH = 304
const MIN_HEIGHT = WIDTH * 1.25
const PICTURE_WIDTH = 1080

/** A quote as a picture, or as text. Only the passage and its book: the notes stay private. */
export function QuoteShareSheet({ book, quote, onClose }: { book: Book; quote: Quote; onClose: () => void }) {
  const card = useRef<ComponentRef<typeof View>>(null)
  const { height: windowHeight } = useWindowDimensions()
  const showSnackbar = useSnackbar()
  const [busy, setBusy] = useState(false)
  const [height, setHeight] = useState(MIN_HEIGHT)

  const shareImage = async () => {
    if (busy) return
    setBusy(true)
    try {
      const width = PICTURE_WIDTH / PixelRatio.get()
      const uri = await captureRef(card, { format: 'png', result: 'tmpfile', width, height: (width * height) / WIDTH })
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartir la cita' })
      onClose()
    } catch (error) {
      if (__DEV__) console.warn('Sharing the quote failed:', error)
      onClose()
      showSnackbar('No se pudo crear la imagen. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const shareText = () => {
    onClose()
    void Share.share({ message: quoteText(quote, book) }).catch(() => undefined)
  }

  return (
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {() => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            Comparte la cita
          </Text>
          {/* A long passage makes a tall picture: it scrolls here and goes whole into the file. */}
          <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: windowHeight * 0.55 }} contentContainerStyle={styles.preview}>
            <View style={styles.rounded}>
              <View ref={card} collapsable={false} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
                <QuoteCard book={book} quote={quote} />
              </View>
            </View>
          </ScrollView>
          <View style={dialogActions}>
            <Button label="Como texto" variant="text" onPress={shareText} />
            <Button label="Compartir imagen" onPress={shareImage} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

/** The shorter the passage, the larger it is set. */
function sizeFor(length: number) {
  if (length <= 90) return { fontSize: 26, lineHeight: 33 }
  if (length <= 180) return { fontSize: 21, lineHeight: 28 }
  if (length <= 320) return { fontSize: 17, lineHeight: 23 }
  return { fontSize: 15, lineHeight: 21 }
}

/** Its text does not follow the system size: it is a picture of a fixed width. */
function QuoteCard({ book, quote }: { book: Book; quote: Quote }) {
  const theme = useTheme()
  const ink = theme.onPrimaryContainer
  return (
    <View accessible accessibilityLabel={`Imagen con la cita: ${quoteText(quote, book)}`} style={[styles.card, { backgroundColor: theme.primaryContainer }]}>
      <View>
        <Text color={theme.accent} allowFontScaling={false} style={styles.mark}>
          “
        </Text>
        <Text color={ink} allowFontScaling={false} style={[styles.passage, sizeFor(quote.text.length)]}>
          {quote.text}
        </Text>
      </View>
      <View style={styles.source}>
        {book.coverUrl ? <SharedCover book={book} width={44} /> : null}
        <View style={styles.names}>
          <Text variant="labelLarge" color={ink} allowFontScaling={false} numberOfLines={2}>
            {titleInSeries(book.title, book.series)}
          </Text>
          <Text variant="labelMedium" color={ink} allowFontScaling={false} numberOfLines={1}>
            {authorsLine(book.authors)}
          </Text>
        </View>
        <Text variant="figure" emphasized color={ink} allowFontScaling={false}>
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
  card: { width: WIDTH, minHeight: MIN_HEIGHT, padding: spacing.xl, justifyContent: 'space-between', gap: spacing.xl },
  mark: { fontFamily: fontFamily.titleBold, fontSize: 72, lineHeight: 72, height: 44 },
  passage: { fontFamily: fontFamily.title },
  source: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  names: { flex: 1, gap: 2 },
})
