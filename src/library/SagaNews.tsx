import { useRouter } from 'expo-router'
import { useEffect, useSyncExternalStore } from 'react'
import { AppState, Pressable, StyleSheet, View } from 'react-native'
import { fetchSeriesVolumes } from '@/search/catalog-facts'
import { getJson } from '@/search/open-library-client'
import { Button } from '@/ui/Button'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { useBooks, useLibrary, useSettings } from './LibraryProvider'
import {
  currentNews,
  lastVolume,
  latestKey,
  newVolumes,
  NEWS_EVERY_MS,
  NEWS_KEY,
  parseNews,
  watchedSagas,
  type Latest,
} from './saga-news'
import { volumeLabel } from './series'
import { adoptNumbering, cataloguePlace, numberSeries, ownPlace, storedNumbering } from './series-numbering'

const CHECKED_KEY = 'saga:checked'

/**
 * Once a week, when the app comes to the front, asks Open Library for the volumes of the sagas
 * being followed and keeps a notice of any that appeared. One request per saga, one after another.
 * Renders nothing.
 */
export function SagaWatcher() {
  const library = useLibrary()
  const settings = useSettings()

  useEffect(() => {
    let running = false
    const check = async () => {
      const checked = Number(settings.text(CHECKED_KEY) ?? 0)
      if (running || Date.now() - checked < NEWS_EVERY_MS) return
      running = true
      try {
        let news = parseNews(settings.text(NEWS_KEY))
        let failed = false
        for (const saga of watchedSagas(library.getSnapshot())) {
          try {
            const volumes = await fetchSeriesVolumes(saga.key, getJson)
            const used = storedNumbering(settings, saga)
            const { numbering, places } = numberSeries(
              saga.books.map((b) => ({ position: b.series?.position ?? null, isbn: b.isbn, title: b.title, authors: b.authors })),
              volumes,
              used,
            )
            if (numbering && !used) {
              adoptNumbering(library, settings, saga, numbering, saga.books.map((b, i) => ({ id: b.id, from: b.series?.position ?? null, to: places[i] ?? null })))
            }
            // Compared by the catalogue's numbers, which never move, and told by the reader's.
            const owned = places.flatMap((p) => (p === null ? [] : [cataloguePlace(numbering, p)]))
            const catalogue = new Map(volumes.flatMap((v) => (Number.isInteger(v.position) && v.position >= 1 ? [[v.position, v.titles[0] ?? ''] as const] : [])))
            const stored = settings.text(latestKey(saga.key))
            const latest = stored ? (JSON.parse(stored) as Latest) : null
            const now = Date.now()
            const found = newVolumes(latest, catalogue, owned).map((f) => ({ ...f, position: ownPlace(numbering, f.position) }))
            news = [
              ...news.filter((n) => !(n.seriesKey === saga.key && found.some((f) => f.position === n.position))),
              ...found.map((f) => ({ seriesKey: saga.key, group: saga.id, name: saga.name, ...f, at: now })),
            ]
            settings.setText(latestKey(saga.key), JSON.stringify({ last: Math.max(latest?.last ?? 0, lastVolume(catalogue, owned)), at: now }))
          } catch {
            // Offline or a refusal: the rest wait for the next opening.
            failed = true
            break
          }
        }
        settings.setText(NEWS_KEY, JSON.stringify(currentNews(news, library.getSnapshot(), Date.now())))
        if (!failed) settings.setText(CHECKED_KEY, String(Date.now()))
      } finally {
        running = false
      }
    }
    void check()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check()
    })
    return () => subscription.remove()
  }, [library, settings])

  return null
}

/** On Inicio: the volumes that came out of the sagas being followed, each one tap away from its saga. */
export function SagaNewsCard({ now }: { now: number }) {
  const router = useRouter()
  const theme = useTheme()
  const settings = useSettings()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const books = useBooks()
  const news = currentNews(parseNews(settings.text(NEWS_KEY)), books, now)
  if (news.length === 0) return null
  return (
    <View style={[styles.card, { backgroundColor: theme.secondaryContainer }]}>
      <Text variant="titleSmall" color={theme.onSecondaryContainer}>
        {news.length === 1 ? 'Ha salido un libro de tus series' : 'Han salido libros de tus series'}
      </Text>
      {news.map((n) => (
        <Pressable
          key={`${n.seriesKey}:${n.position}`}
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/series/[id]', params: { id: n.group } })}
          style={styles.row}
        >
          <Text variant="bodyMedium" emphasized color={theme.onSecondaryContainer}>
            {n.name} · {volumeLabel({ position: n.position })}
          </Text>
          <Text variant="bodyMedium" color={theme.onSecondaryContainer} numberOfLines={2}>
            {n.title}
          </Text>
        </Pressable>
      ))}
      <View style={styles.actions}>
        <Button label="Entendido" variant="text" onPress={() => settings.setText(NEWS_KEY, '[]')} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  // A 48dp target for each line.
  row: { minHeight: 48, justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
})
