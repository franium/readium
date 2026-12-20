import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { Tick } from '@/ui/Tick'
import { useNow } from '@/ui/useNow'
import { authorsLine, formatRecentDate, largeCoverUrl, type Book } from './book'
import { titleInSeries } from './series'
import { BookProgress, PageSheet } from './PageProgress'

type Props = {
  book: Book
  /** Sage instead of sand, for the card that leads the list. */
  highlighted: boolean
  onLongPress?: () => void
  /** Set while several books are being chosen: the card ticks itself instead of opening the book. */
  checked?: boolean
  onToggle?: () => void
}

/** A book being read in Biblioteca: since when, how far along, and the page to note. */
export function ReadingBookCard({ book, highlighted, onLongPress, checked, onToggle }: Props) {
  const theme = useTheme()
  const now = useNow()
  const { coverRef, open } = useOpenBook()
  const [editingPage, setEditingPage] = useState(false)
  const choosing = checked !== undefined
  const since = book.startedAt === null ? null : `Desde ${formatRecentDate(book.startedAt, now)}`
  const muted = highlighted ? theme.onPrimaryContainer : theme.onSurfaceVariant
  return (
    <View style={[styles.card, { backgroundColor: highlighted ? theme.primaryContainer : theme.surfaceContainerLow }]}>
      <PressableScale
        accessibilityRole={choosing ? 'checkbox' : 'button'}
        accessibilityState={choosing ? { checked } : undefined}
        accessibilityLabel={[book.title, authorsLine(book.authors), since].filter(Boolean).join(', ')}
        accessibilityHint={choosing ? undefined : 'Abre el detalle del libro'}
        onPress={choosing ? onToggle : () => open(book)}
        onLongPress={onLongPress}
        pressedScale={0.98}
        style={styles.main}
      >
        <Cover ref={coverRef} uri={largeCoverUrl(book.coverUrl)} fallbackUri={book.coverUrl} title={book.title} width={64} />
        <View style={styles.text}>
          <View style={styles.heading}>
            <Text variant="titleLarge" color={highlighted ? theme.onPrimaryContainer : theme.onSurface} numberOfLines={3} style={styles.title}>
              {titleInSeries(book.title, book.series)}
            </Text>
            {choosing ? (
              <Tick checked={checked} />
            ) : since ? (
              <Text variant="bodySmall" color={muted} style={styles.since}>
                {since}
              </Text>
            ) : null}
          </View>
          <Text variant="bodyMedium" color={muted} numberOfLines={1}>
            {authorsLine(book.authors)}
          </Text>
          <BookProgress book={book} compact color={muted} trackColor={highlighted ? theme.inset : theme.surfaceContainerHigh} />
        </View>
      </PressableScale>
      {choosing ? null : (
        <Button label="Anotar página" variant="tonal" size="small" onPress={() => setEditingPage(true)} style={styles.note} />
      )}
      {editingPage ? <PageSheet book={book} onClose={() => setEditingPage(false)} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.gutter, marginTop: spacing.lg, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md },
  main: { flexDirection: 'row', gap: spacing.lg },
  text: { flex: 1 },
  heading: { flexDirection: 'row', gap: spacing.sm },
  title: { flex: 1 },
  // Level with the title's first line.
  since: { paddingTop: 6 },
  note: { alignSelf: 'flex-end', paddingHorizontal: spacing.lg },
})
