import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { fetchCatalogFacts, fetchMissingVolumes, type MissingVolumes } from '@/search/catalog-facts'
import { hardcoverSession, useHardcoverConnected } from '@/search/hardcover-auth'
import { createHardcoverSeriesClient } from '@/search/hardcover-series'
import { getJson } from '@/search/open-library-client'
import { searchClient } from '@/search/useBookSearch'
import { Button } from '@/ui/Button'
import { Dialog, dialogActions } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { PressableScale } from '@/ui/PressableScale'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { useNow } from '@/ui/useNow'
import { findDuplicate, type Book } from './book'
import { bookCount } from './group'
import { BookRow } from './BookRow'
import { useBooks, useLibrary, useSettings } from './LibraryProvider'
import { volumeLabel, type SeriesGroup } from './series'
import { adoptNumbering, numberedFacts, storedNumbering, type Numbering, type OwnedVolume } from './series-numbering'

const MAX_SHOWN = 5
/** For adding them all; no series is this long. */
const ALL = 500
/** New volumes come out: an answer is asked again after this long. */
const STALE_MS = 30 * 24 * 60 * 60 * 1000

/** What was found, and the volumes that were here then: with others, it is asked again. `unknown`: the source does not know the series. */
type Answer = MissingVolumes & { at: number; owned: string; unknown?: true }

type Source = 'Hardcover' | 'Open Library'

const hardcoverSeries = createHardcoverSeriesClient((url, init) => fetch(url, init), hardcoverSession)

const read = (text: string | null): Answer | null => (text ? (JSON.parse(text) as Answer) : null)

/** Hardcover said, not long ago, that it does not know the series. */
const hardcoverUnknown = (answer: Answer | null, now: number) => answer?.unknown === true && now - answer.at < STALE_MS

/** Books asked about Open Library's id of their series this session: the page does not ask again on every visit. */
const askedForKey = new Set<string>()
/** A few volumes are enough: they all point to the same series. */
const KEY_TRIES = 3

/**
 * What the series page suggests: the missing volumes. Hardcover's when it is connected, since it knows
 * sagas better; Open Library's when it is not, or when Hardcover does not know the series or fails.
 * Without Open Library's id of the series, the page asks for it with its own books instead of waiting
 * for the background lookup. When neither knows the series, nothing is shown.
 */
export function SeriesSuggestions({ group }: { group: SeriesGroup }) {
  const library = useLibrary()
  const settings = useSettings()
  const now = useNow()
  const connected = useHardcoverConnected()
  // v2: the first answers had the volumes' titles in English. v3: they counted volumes not out yet. v4: they left out those before the first.
  const hardcoverAs = `series:hardcover:v4:${group.id}`
  const [hardcoverFailed, setHardcoverFailed] = useState(false)
  const withHardcover = connected === true && !hardcoverFailed && !hardcoverUnknown(read(settings.text(hardcoverAs)), now)
  const key = group.key
  const ids = group.books.map((b) => b.id).join()

  useEffect(() => {
    // Open Library's id is needed only without Hardcover; while the sign-in is being read, wait.
    if (key || connected === null || withHardcover) return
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
          library.classify(book.id, numberedFacts(settings, await fetchCatalogFacts(book, getJson)))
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
  }, [key, ids, library, settings, connected, withHardcover])

  if (connected === null) return null
  if (withHardcover) {
    return (
      <MissingInSeries
        key={`hardcover:${group.id}`}
        group={group}
        source="Hardcover"
        storedAs={hardcoverAs}
        seriesKey={key}
        fetchMissing={hardcoverSeries.missing}
        // Unknown there, or Hardcover failed (its limits, an expired sign-in): Open Library takes over.
        onUnavailable={() => setHardcoverFailed(true)}
      />
    )
  }
  return key ? (
    <MissingInSeries
      key={key}
      group={group}
      source="Open Library"
      storedAs={`series:missing:v2:${key}`}
      seriesKey={key}
      fetchMissing={(owned, limit, numbering) => fetchMissingVolumes(key, owned, getJson, limit, numbering)}
    />
  ) : null
}

/** Announced volumes are said apart: they cannot be read yet. */
const upcomingLine = (upcoming: number) =>
  upcoming === 0 ? null : upcoming === 1 ? 'Hay otro anunciado que aún no ha salido.' : `Hay ${upcoming} más anunciados que aún no han salido.`

type MissingProps = {
  group: SeriesGroup
  source: Source
  /** Where the answer is remembered. */
  storedAs: string
  /** Open Library's id of the series, given to the volumes added from here. */
  seriesKey: string | undefined
  /** Null when the source does not know the series; rejects when it fails. */
  fetchMissing: (owned: OwnedVolume[], limit: number, numbering: Numbering | null) => Promise<MissingVolumes | null>
  onUnavailable?: () => void
}

const ownedOf = (group: SeriesGroup): OwnedVolume[] =>
  group.books.map((b) => ({ position: b.series?.position ?? null, isbn: b.isbn, title: b.title, authors: b.authors }))

/** The volumes of a series that are not in the library, one tap away from Por leer. Looked up once and remembered. */
export function MissingInSeries({ group, source, storedAs, seriesKey, fetchMissing, onUnavailable }: MissingProps) {
  const theme = useTheme()
  const settings = useSettings()
  const library = useLibrary()
  const books = useBooks()
  const now = useNow()
  const showSnackbar = useSnackbar()
  const [answer, setAnswer] = useState<Answer | null>(() => read(settings.text(storedAs)))
  // Where the volumes come from, behind the info button.
  const [about, setAbout] = useState(false)
  const [adding, setAdding] = useState(false)
  // The latest ones, without asking again because the page drew itself anew.
  const ask = useRef({ fetchMissing, onUnavailable, group })
  useEffect(() => {
    ask.current = { fetchMissing, onUnavailable, group }
  })

  const positions = group.books.flatMap((book) => book.series?.position ?? [])
  const owned = positions.join()
  useEffect(() => {
    const known = read(settings.text(storedAs))
    if (known && !known.unknown && known.owned === owned && now - known.at < STALE_MS) return
    let current = true
    const asked = ask.current.group
    const stored = storedNumbering(settings, asked)
    ask.current.fetchMissing(ownedOf(asked), MAX_SHOWN, stored).then(
      (found) => {
        if (found?.numbering && !stored) {
          adoptNumbering(library, settings, asked, found.numbering, asked.books.map((b, i) => {
            const from = b.series?.position ?? null
            return { id: b.id, from, to: found.places?.[i] ?? from }
          }))
        }
        const next: Answer = found ? { total: found.total, volumes: found.volumes, ...(found.upcoming && { upcoming: found.upcoming }), at: Date.now(), owned } : { total: 0, volumes: [], at: Date.now(), owned, unknown: true }
        settings.setText(storedAs, JSON.stringify(next))
        if (!current) return
        setAnswer(next)
        if (!found) ask.current.onUnavailable?.()
      },
      // Offline or the source failed: asked again the next time the page opens.
      () => {
        if (current) ask.current.onUnavailable?.()
      },
    )
    return () => {
      current = false
    }
  }, [library, settings, storedAs, owned, now])

  // A volume may be here without its number, or not known to belong to the series.
  const isHere = ({ position, book }: MissingVolumes['volumes'][number], books: readonly Book[]) =>
    positions.includes(position) || books.some((b) => b.id === book.id) || findDuplicate(books, book) !== undefined
  const missing = answer?.volumes.filter((volume) => !isHere(volume, books)) ?? []
  const total = answer ? answer.total - (answer.volumes.length - missing.length) : 0

  useEffect(() => {
    for (const { book } of missing) searchClient.remember(book)
  })

  const addAll = async () => {
    if (adding) return
    setAdding(true)
    try {
      // Only the first ones are shown: the rest are looked up now.
      const all = total > missing.length ? ((await fetchMissing(ownedOf(group), ALL, storedNumbering(settings, group)))?.volumes ?? missing) : missing
      const added = library.addVolumes(
        all.filter((volume) => !isHere(volume, library.getSnapshot())),
        { name: group.name, key: seriesKey },
      )
      haptic.confirm()
      showSnackbar(`${bookCount(added.length)} en Por leer`, { label: 'Deshacer', onPress: () => library.removeMany(added) })
    } catch {
      showSnackbar('No se han podido buscar todos. Inténtalo otra vez.')
    } finally {
      setAdding(false)
    }
  }

  if (missing.length === 0) return null
  // Books without a number could be any of the missing ones: then there is no telling how many.
  const numbered = positions.length === group.books.length

  return (
    <View style={[styles.card, { backgroundColor: theme.surfaceContainerLow }]}>
      <View style={styles.heading}>
        <View style={styles.flex}>
          <Text variant="titleLarge" accessibilityRole="header">
            {!numbered ? 'Otros de la serie' : total === 1 ? 'Te falta 1 libro' : `Te faltan ${total} libros`}
          </Text>
          <PressableScale
            accessibilityRole="button"
            accessibilityHint="Explica de dónde salen estos libros"
            onPress={() => setAbout(true)}
            hitSlop={{ top: 4, bottom: 16, left: spacing.md, right: spacing.md }}
            rippleColor={theme.ripple}
            style={styles.source}
          >
            <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
              {`Según ${source}`}
            </Text>
            <Icon name="info" size={16} />
          </PressableScale>
        </View>
        {missing.length > 1 ? (
          <Button
            label={adding ? 'Añadiendo…' : 'Todos'}
            accessibilityLabel={adding ? 'Añadiendo' : 'Añadir todos a Por leer'}
            variant="tonal"
            size="small"
            icon="bookmark_add"
            onPress={() => void addAll()}
            style={styles.addAll}
          />
        ) : null}
      </View>
      {about ? (
        <Dialog
          title="Libros que te faltan"
          supporting={[
            `Salen de ${source}.`,
            total > missing.length ? `Aquí ves los ${missing.length} primeros.` : null,
            upcomingLine(answer?.upcoming ?? 0),
          ]
            .filter(Boolean)
            .join(' ')}
          onDismiss={() => setAbout(false)}
        >
          {(leave) => (
            <View style={dialogActions}>
              <Button label="Entendido" variant="text" onPress={() => leave(() => setAbout(false))} />
            </View>
          )}
        </Dialog>
      ) : null}
      <View>
        {missing.map(({ position, book }) => (
          <BookRow
            key={book.id}
            book={book}
            titleLines={3}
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
                  library.setSeries(book.id, { name: group.name, position, ...(seriesKey && { key: seriesKey }) })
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
  flex: { flex: 1 },
  // One sand card like those of the volumes above; the rows bring their own side padding.
  card: { borderRadius: radius.xl, marginTop: spacing.lg, paddingTop: spacing.gutter, paddingBottom: spacing.sm, gap: spacing.sm, overflow: 'hidden' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.gutter },
  source: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 28, borderRadius: radius.sm },
  addAll: { paddingHorizontal: spacing.lg },
})
