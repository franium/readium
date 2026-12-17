import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { fetchMissingVolumes, type MissingVolumes } from '@/search/catalog-facts'
import { getJson } from '@/search/open-library-client'
import { searchClient } from '@/search/useBookSearch'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { useNow } from '@/ui/useNow'
import { findDuplicate } from './book'
import { BookRow } from './BookRow'
import { useBooks, useLibrary, useSettings } from './LibraryProvider'
import { volumeLabel, type SeriesGroup } from './series'

const MAX_SHOWN = 5
/** New volumes come out: an answer is asked again after this long. */
const STALE_MS = 30 * 24 * 60 * 60 * 1000

/** What was found, and the volumes that were here then: with others, it is asked again. */
type Answer = MissingVolumes & { at: number; owned: string }

/** The volumes of a series that are not in the library, one tap away from Por leer. Looked up once and remembered. */
export function MissingInSeries({ group, seriesKey }: { group: SeriesGroup; seriesKey: string }) {
  const theme = useTheme()
  const settings = useSettings()
  const library = useLibrary()
  const books = useBooks()
  const now = useNow()
  const showSnackbar = useSnackbar()
  const storedAs = `series:missing:${seriesKey}`
  const [answer, setAnswer] = useState<Answer | null>(() => {
    const text = settings.text(storedAs)
    return text ? (JSON.parse(text) as Answer) : null
  })

  const positions = group.books.flatMap((book) => book.series?.position ?? [])
  const owned = positions.join()
  useEffect(() => {
    const text = settings.text(storedAs)
    const known = text ? (JSON.parse(text) as Answer) : null
    if (known && known.owned === owned && now - known.at < STALE_MS) return
    let current = true
    fetchMissingVolumes(seriesKey, owned === '' ? [] : owned.split(',').map(Number), getJson, MAX_SHOWN).then(
      (found) => {
        const next: Answer = { ...found, at: Date.now(), owned }
        settings.setText(storedAs, JSON.stringify(next))
        if (current) setAnswer(next)
      },
      // Offline: asked again the next time the page opens.
      () => {},
    )
    return () => {
      current = false
    }
  }, [settings, storedAs, seriesKey, owned, now])

  // A volume may be here without its number, or not known to belong to the series.
  const isHere = ({ position, book }: MissingVolumes['volumes'][number]) =>
    positions.includes(position) || books.some((b) => b.id === book.id) || findDuplicate(books, book) !== undefined
  const missing = answer?.volumes.filter((volume) => !isHere(volume)) ?? []
  const total = answer ? answer.total - (answer.volumes.length - missing.length) : 0

  useEffect(() => {
    for (const { book } of missing) searchClient.remember(book)
  })

  if (missing.length === 0) return null
  // Books without a number could be any of the missing ones: then there is no telling how many.
  const numbered = positions.length === group.books.length

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <Text variant="titleLarge" accessibilityRole="header">
          {!numbered ? 'Otros de la saga' : total === 1 ? 'Te falta 1 libro' : `Te faltan ${total} libros`}
        </Text>
        <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
          {total > missing.length ? `Los ${missing.length} primeros, según Open Library.` : 'Según Open Library.'}
        </Text>
      </View>
      <View style={styles.rows}>
        {missing.map(({ position, book }) => (
          <BookRow
            key={book.id}
            book={book}
            meta={
              <Text variant="labelLarge" color={theme.primary}>
                {volumeLabel({ position })}
              </Text>
            }
            trailing={
              <IconButton
                icon="bookmark_add"
                accessibilityLabel={`Añadir ${book.title} a Por leer`}
                onPress={() => {
                  haptic.confirm()
                  library.add(book, 'want')
                  library.setSeries(book.id, { name: group.name, position, key: seriesKey })
                  showSnackbar('Añadido a Por leer', { label: 'Deshacer', onPress: () => library.remove(book.id) })
                }}
              />
            }
          />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm, paddingTop: spacing.lg },
  heading: { gap: 2 },
  // The rows bring their own side padding.
  rows: { marginHorizontal: -spacing.gutter },
})
