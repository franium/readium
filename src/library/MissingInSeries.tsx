import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { fetchCatalogFacts, fetchMissingVolumes, type MissingVolumes } from '@/search/catalog-facts'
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

/** Books asked about Open Library's id of their series this session: the page does not ask again on every visit. */
const askedForKey = new Set<string>()
/** A few volumes are enough: they all point to the same series. */
const KEY_TRIES = 3

/**
 * What the series page suggests: the missing volumes once Open Library's id of the series is known.
 * Without it, the page asks for it with its own books instead of waiting for the background lookup;
 * when Open Library does not know the series, nothing is shown.
 */
export function SeriesSuggestions({ group }: { group: SeriesGroup }) {
  const library = useLibrary()
  const key = group.key
  const ids = group.books.map((b) => b.id).join()

  useEffect(() => {
    if (key) return
    // Numbered volumes first: their place in the series confirms it is the same one.
    const candidates = [...group.books]
      .sort((a, b) => Number(b.series?.position != null) - Number(a.series?.position != null))
      .filter((b) => !askedForKey.has(b.id))
      .slice(0, KEY_TRIES)
    if (candidates.length === 0) return
    let current = true
    void (async () => {
      for (const book of candidates) {
        if (!current) return
        try {
          library.classify(book.id, await fetchCatalogFacts(book, getJson))
        } catch {
          // Offline: tried again the next time the page opens.
          return
        }
        askedForKey.add(book.id)
        if (library.get(book.id)?.series?.key) return
      }
    })()
    return () => {
      current = false
    }
    // The books, not each change to them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ids, library])

  return key ? <MissingInSeries key={key} group={group} seriesKey={key} /> : null
}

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
