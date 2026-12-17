import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { fetchNextVolume } from '@/search/catalog-facts'
import { getJson } from '@/search/open-library-client'
import { searchClient } from '@/search/useBookSearch'
import { IconButton } from '@/ui/IconButton'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { findDuplicate, type Book, type BookInfo } from './book'
import { BookRow } from './BookRow'
import { useSettings } from './LibraryProvider'
import { seriesProgress, type SeriesProgress } from './series'

const MAX_SHOWN = 3
/** New volumes come out: an answer is asked again after this long. */
const STALE_MS = 30 * 24 * 60 * 60 * 1000

type Answer = { at: number; book: BookInfo | null }
type Suggestion = { series: SeriesProgress; book: BookInfo; saved: boolean }

const hiddenKey = ({ id, position }: SeriesProgress) => `series:hidden:${id}:${position}`
const answerKey = ({ key, position }: SeriesProgress) => `series:next:${key}:${position}`

/**
 * The books that follow the sagas read lately: from the library, or else looked up once and
 * remembered on the phone.
 */
export function NextInSeries({ books, now, children }: { books: Book[]; now: number; children: (rows: ReactNode) => ReactNode }) {
  const theme = useTheme()
  const settings = useSettings()
  const showSnackbar = useSnackbar()
  const [, refresh] = useState(0)
  const pending = useMemo(() => seriesProgress(books, now), [books, now])
  const visible = pending.filter((series) => !settings.text(hiddenKey(series)))

  const answerOf = (series: SeriesProgress): Answer | null => {
    const text = settings.text(answerKey(series))
    return text ? (JSON.parse(text) as Answer) : null
  }
  const unknown = visible
    .slice(0, MAX_SHOWN)
    .find((series) => !series.next && series.key && now - (answerOf(series)?.at ?? 0) > STALE_MS)
  const unknownKey = unknown?.key
  const unknownPosition = unknown?.position
  useEffect(() => {
    if (unknownKey === undefined || unknownPosition === undefined) return
    let current = true
    fetchNextVolume(unknownKey, unknownPosition, getJson).then(
      (book) => {
        settings.setText(`series:next:${unknownKey}:${unknownPosition}`, JSON.stringify({ at: Date.now(), book } satisfies Answer))
        if (current) refresh((n) => n + 1)
      },
      // Offline: asked again the next time Inicio opens.
      () => {},
    )
    return () => {
      current = false
    }
  }, [unknownKey, unknownPosition, settings])

  const suggestions = visible
    .flatMap((series): Suggestion[] => {
      if (series.next) return [{ series, book: series.next, saved: true }]
      const book = answerOf(series)?.book
      if (!book) return []
      // It may be here already, from another source and not known to belong to the series.
      const own = books.find((b) => b.id === book.id) ?? findDuplicate(books, book)
      if (own) return own.shelf === 'want' ? [{ series, book: own, saved: true }] : []
      return [{ series, book, saved: false }]
    })
    .slice(0, MAX_SHOWN)

  useEffect(() => {
    for (const { book, saved } of suggestions) if (!saved) searchClient.remember(book)
  })

  if (suggestions.length === 0) return null
  return children(
    <View style={styles.rows}>
      {suggestions.map(({ series, book, saved }) => (
        <BookRow
          key={series.id}
          book={book}
          meta={
            <Text variant="labelLarge" color={theme.primary} numberOfLines={2}>
              {saved ? `Sigue a ${series.name}, en Por leer` : `Sigue a ${series.name}`}
            </Text>
          }
          trailing={
            <IconButton
              icon="close"
              accessibilityLabel={`No sugerir ${book.title}`}
              onPress={() => {
                settings.setText(hiddenKey(series), '1')
                refresh((n) => n + 1)
                showSnackbar('No te lo volveremos a sugerir', {
                  label: 'Deshacer',
                  onPress: () => {
                    settings.clear(hiddenKey(series))
                    refresh((n) => n + 1)
                  },
                })
              }}
            />
          }
        />
      ))}
    </View>,
  )
}

const styles = StyleSheet.create({
  // The rows bring their own side padding.
  rows: { marginHorizontal: -spacing.gutter },
})
