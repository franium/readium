import * as Sharing from 'expo-sharing'
import { useRef, useState, type ComponentRef } from 'react'
import { PixelRatio, Share, StyleSheet, View } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions } from '@/ui/Dialog'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { Wordmark } from '@/ui/Wordmark'
import { authorsLine, type Book } from './book'
import { titleInSeries } from './series'
import { wishList, wishListText } from './wish-list'
import { SharedCover } from './YearShare'

/** On screen, in dp; the picture comes out at 1080 × 1350, like the year's. */
const WIDTH = 304
const HEIGHT = WIDTH * 1.25
const PICTURE_WIDTH = 1080
/** Two rows of four fit with their titles; a longer list ends in a tile with how many more. */
const SLOTS = 8
const COLUMNS = 4

/**
 * The wish list, as a picture with the covers or as text with the ISBNs: the picture shows the books,
 * the text lets whoever gives one find the very edition in a shop.
 */
export function WishListShareSheet({ books, onClose }: { books: readonly Book[]; onClose: () => void }) {
  const card = useRef<ComponentRef<typeof View>>(null)
  const showSnackbar = useSnackbar()
  const [busy, setBusy] = useState(false)
  const wished = wishList(books)

  const shareImage = async () => {
    if (busy) return
    setBusy(true)
    try {
      const width = PICTURE_WIDTH / PixelRatio.get()
      const uri = await captureRef(card, { format: 'png', result: 'tmpfile', width, height: width * 1.25 })
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartir tu lista de deseos' })
      onClose()
    } catch (error) {
      if (__DEV__) console.warn('Sharing the wish list failed:', error)
      onClose()
      showSnackbar('No se pudo crear la imagen. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const shareText = () => {
    onClose()
    void Share.share({ message: wishListText(books) }).catch(() => undefined)
  }

  return (
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {() => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            Comparte tu lista de deseos
          </Text>
          <View style={styles.preview}>
            <View style={styles.rounded}>
              <View ref={card} collapsable={false}>
                <WishListCard books={wished} />
              </View>
            </View>
          </View>
          <View style={dialogActions}>
            <Button label="Como texto" variant="text" onPress={shareText} />
            <Button label="Compartir imagen" onPress={shareImage} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

/** Its text does not follow the system size: it is a picture of a fixed size. */
function WishListCard({ books }: { books: readonly Book[] }) {
  const theme = useTheme()
  const ink = theme.onPrimaryContainer
  const more = books.length > SLOTS ? books.length - (SLOTS - 1) : 0
  const shown = more > 0 ? books.slice(0, SLOTS - 1) : books
  return (
    <View
      accessible
      accessibilityLabel={`Imagen con tu lista de deseos: ${books.length === 1 ? '1 libro' : `${books.length} libros`}`}
      style={[styles.card, { backgroundColor: theme.primaryContainer }]}
    >
      <View style={styles.header}>
        <Text variant="labelLarge" color={ink} allowFontScaling={false}>
          Mi lista de deseos
        </Text>
        <Text variant="titleLarge" emphasized color={ink} allowFontScaling={false}>
          <Wordmark />
        </Text>
      </View>

      <View style={styles.grid}>
        {shown.map((book) => (
          <View key={book.id} style={styles.item}>
            <SharedCover book={book} width={COVER_WIDTH} />
            <Text variant="labelSmall" emphasized color={ink} allowFontScaling={false} numberOfLines={2} style={styles.title}>
              {titleInSeries(book.title, book.series)}
            </Text>
            <Text variant="labelSmall" color={ink} allowFontScaling={false} numberOfLines={1} style={styles.author}>
              {authorsLine(book.authors)}
            </Text>
          </View>
        ))}
        {more > 0 ? (
          <View style={styles.item}>
            <View style={[styles.more, { backgroundColor: theme.inset }]}>
              <Text variant="titleLarge" color={ink} allowFontScaling={false}>
                +{more}
              </Text>
              <Text variant="labelSmall" color={ink} allowFontScaling={false}>
                {more === 1 ? 'libro más' : 'libros más'}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  )
}

const GAP = 10
const COVER_WIDTH = (WIDTH - spacing.gutter * 2 - GAP * (COLUMNS - 1)) / COLUMNS

const styles = StyleSheet.create({
  preview: { alignItems: 'center' },
  // Around the picture, not in it: its corners would come out transparent.
  rounded: { borderRadius: radius.card, overflow: 'hidden' },
  card: { width: WIDTH, height: HEIGHT, padding: spacing.gutter, gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: spacing.md },
  item: { width: COVER_WIDTH, gap: 2 },
  title: { marginTop: spacing.xs, fontSize: 10, lineHeight: 13 },
  author: { fontSize: 9, lineHeight: 12, opacity: 0.8 },
  more: { width: COVER_WIDTH, height: COVER_WIDTH * 1.5, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center' },
})
