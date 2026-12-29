import * as Sharing from 'expo-sharing'
import { useRef, useState, type ComponentRef } from 'react'
import { Image, PixelRatio, StyleSheet, View } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions } from '@/ui/Dialog'
import { tenths } from '@/ui/rating'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { Wordmark } from '@/ui/Wordmark'
import { largeCoverUrl, type Book } from './book'
import type { YearSummary } from './year'
import type { YearDays } from './year-days'
import { YearDaysGrid } from './YearDaysGrid'

const NUMBER_FORMAT = new Intl.NumberFormat('es-ES', { useGrouping: true })
/** On screen, in dp; the picture comes out at 1080 × 1350, which chats and social networks show whole. */
const WIDTH = 304
const HEIGHT = WIDTH * 1.25
const PICTURE_WIDTH = 1080

/** Shows the year as a picture before it is shared. Only figures and titles: nothing private is in it. */
export function YearShareSheet({ year, summary, days, onClose }: { year: number; summary: YearSummary; days: YearDays; onClose: () => void }) {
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
                <YearCard year={year} summary={summary} days={days} />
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

const MONTH_NAME = new Intl.DateTimeFormat('es-ES', { month: 'long' })
const INITIALS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const BAR_HEIGHT = 36
const COVERS = 4
/** With fewer, the months say more than an empty grid. */
const DAYS_WORTH_SHOWING = 30
const COVER_WIDTH = 56

/** The two most telling things there are to say, besides the figures. */
function highlights({ author, bestMonth, longestStreak, longest }: YearSummary): { label: string; value: string }[] {
  return [
    author && { label: 'A quien más leí', value: author.name },
    bestMonth === null ? null : { label: 'Mi mes más lector', value: MONTH_NAME.format(new Date(2026, bestMonth, 1)) },
    longestStreak > 1 ? { label: 'Mi mejor racha', value: `${longestStreak} días` } : null,
    longest?.pageCount ? { label: 'El más largo', value: longest.title } : null,
  ]
    .filter((fact) => fact !== null)
    .slice(0, 2)
}

/** Its text does not follow the system size: it is a picture of a fixed size. */
function YearCard({ year, summary, days }: { year: number; summary: YearSummary; days: YearDays }) {
  const theme = useTheme()
  const { finished, pages, averageRating, months, bestMonth, favourites } = summary
  const ink = theme.onPrimaryContainer
  const most = Math.max(...months)
  const dayByDay = days.read >= DAYS_WORTH_SHOWING
  // The days take the room of the facts.
  const facts = dayByDay ? [] : highlights(summary)
  return (
    <View
      accessible
      accessibilityLabel={`Imagen con tu ${year}: ${finished} libros y ${NUMBER_FORMAT.format(pages)} páginas`}
      style={[styles.card, { backgroundColor: theme.primaryContainer }]}
    >
      <View style={styles.row}>
        <Text variant="labelLarge" color={ink} allowFontScaling={false}>
          Mi {year} en libros
        </Text>
        <Text variant="titleLarge" emphasized color={ink} allowFontScaling={false}>
          <Wordmark />
        </Text>
      </View>

      <View style={styles.row}>
        <View style={styles.hero}>
          <Text variant="displayMedium" color={ink} allowFontScaling={false}>
            {finished}
          </Text>
          <Text variant="titleLarge" color={ink} allowFontScaling={false}>
            {finished === 1 ? 'libro' : 'libros'}
          </Text>
        </View>
        <View style={styles.side}>
          {pages > 0 ? (
            <Text variant="figure" color={ink} allowFontScaling={false}>
              {NUMBER_FORMAT.format(pages)} {pages === 1 ? 'página' : 'páginas'}
            </Text>
          ) : null}
          {averageRating !== null ? (
            <Text variant="figure" color={ink} allowFontScaling={false}>
              {tenths(averageRating)} de media
            </Text>
          ) : null}
        </View>
      </View>

      {dayByDay ? (
        <View style={styles.block}>
          <Text variant="labelMedium" color={ink} allowFontScaling={false}>
            {days.read} días leyendo
          </Text>
          <YearDaysGrid days={days} color={ink} height={6} gap={2} />
        </View>
      ) : most > 0 ? (
        <View style={styles.months}>
          {months.map((count, month) => (
            <View key={month} style={styles.month}>
              <View
                style={[
                  styles.bar,
                  { height: count > 0 ? Math.max(6, (count / most) * BAR_HEIGHT) : 2, backgroundColor: month === bestMonth ? theme.accent : ink },
                  count === 0 && styles.faint,
                ]}
              />
              <Text variant="labelSmall" color={ink} allowFontScaling={false}>
                {INITIALS[month]}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {favourites.length > 0 ? (
        <View style={styles.block}>
          <Text variant="labelMedium" color={ink} allowFontScaling={false}>
            {favourites.length === 1 ? 'Mi favorito' : 'Mis favoritos'}
          </Text>
          <View style={styles.covers}>
            {favourites.slice(0, COVERS).map((book) => (
              <SharedCover key={book.id} book={book} />
            ))}
          </View>
        </View>
      ) : null}

      {facts.length > 0 ? (
        <View style={styles.facts}>
          {facts.map(({ label, value }) => (
            <View key={label} style={styles.fact}>
              <Text variant="labelSmall" color={ink} allowFontScaling={false}>
                {label}
              </Text>
              <Text variant="figure" color={ink} allowFontScaling={false} numberOfLines={1}>
                {value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  )
}

/**
 * React Native's own Image, not the one of expo-image that the rest of Readium uses: that one keeps
 * its pictures in the graphics memory, and drawing the card into a file would fail. The title is
 * under the picture, and shows when there is none.
 */
export function SharedCover({ book, width = COVER_WIDTH }: { book: Book; width?: number }) {
  const theme = useTheme()
  const uri = largeCoverUrl(book.coverUrl)
  return (
    <View style={[styles.cover, { width, height: width * 1.5, backgroundColor: theme.inset }]}>
      <Text variant="labelSmall" color={theme.onSurface} allowFontScaling={false} numberOfLines={4} style={styles.coverTitle}>
        {book.title}
      </Text>
      {uri ? <Image source={{ uri }} resizeMode="cover" fadeDuration={0} style={StyleSheet.absoluteFill} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center' },
  // Around the picture, not in it: its corners would come out transparent.
  rounded: { borderRadius: radius.card, overflow: 'hidden' },
  card: { width: WIDTH, height: HEIGHT, padding: spacing.gutter, justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  hero: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  side: { alignItems: 'flex-end' },
  months: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  month: { flex: 1, alignItems: 'center', gap: 2 },
  bar: { alignSelf: 'stretch', borderRadius: 3 },
  faint: { opacity: 0.3 },
  block: { gap: spacing.xs },
  covers: { flexDirection: 'row', gap: spacing.md },
  cover: { borderRadius: radius.xs, overflow: 'hidden' },
  coverTitle: { padding: spacing.xs },
  facts: { flexDirection: 'row', gap: spacing.md },
  // Each takes the room its own words need, so a long name is not cut to a half.
  fact: { flexGrow: 1, flexShrink: 1 },
})
