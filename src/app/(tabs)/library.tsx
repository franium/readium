import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import {
  BOOK_SORT_LABEL,
  filterBooks,
  readingProgress,
  SHELF_LABEL,
  SHELVES,
  shelfCounts,
  sortBooks,
  type Book,
  type BookSort,
  type Shelf,
} from '@/library/book'
import { BookRow } from '@/library/BookRow'
import { pageLabel } from '@/library/PageProgress'
import { useBooks } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { haptic } from '@/ui/haptics'
import type { IconName } from '@/ui/Icon'
import { enterFromSide } from '@/ui/motion'
import { ProgressBar } from '@/ui/ProgressBar'
import { RatingStars } from '@/ui/RatingStars'
import { MenuChip } from '@/ui/Menu'
import { Screen, useScreenScroll } from '@/ui/Screen'
import { SearchBar } from '@/ui/SearchBar'
import { Tabs } from '@/ui/Tabs'
import { spacing } from '@/ui/theme'

const EMPTY: Record<Shelf, { icon: IconName; title: string; body: string }> = {
  reading: {
    icon: 'auto_stories',
    title: 'No estás leyendo nada',
    body: 'Cuando empieces un libro, márcalo como Leyendo desde su ficha.',
  },
  want: {
    icon: 'bookmark',
    title: 'Tu lista está vacía',
    body: 'Guarda aquí los libros que quieres leer. Búscalos y pulsa el marcador.',
  },
  read: {
    icon: 'done_all',
    title: 'Aún no has terminado ninguno',
    body: 'Los libros que marques como leídos aparecerán aquí con tu puntuación.',
  },
}

/** Horizontal travel before the swipe claims the touch, and the distance or speed that changes shelf. */
const SWIPE_SLOP = 16
const SWIPE_DISTANCE = 64
const SWIPE_VELOCITY = 500

function isShelf(value: unknown): value is Shelf {
  return typeof value === 'string' && (SHELVES as readonly string[]).includes(value)
}

export default function LibraryScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ shelf?: string }>()
  const books = useBooks()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<BookSort>('date')
  const matching = useMemo(() => filterBooks(books, query), [books, query])
  const searching = query.trim() !== ''
  // While searching, counts show where the matches are.
  const counts = useMemo(() => shelfCounts(searching ? matching : books), [searching, matching, books])
  const [selected, setSelected] = useState<{ shelf: Shelf; direction: 'forward' | 'back' } | null>(null)
  // A new shelf link (from Inicio) wins over the last manual choice.
  const [linkedShelf, setLinkedShelf] = useState(params.shelf)
  if (params.shelf !== linkedShelf) {
    setLinkedShelf(params.shelf)
    setSelected(null)
  }
  const shelf: Shelf =
    selected?.shelf ?? (isShelf(params.shelf) ? params.shelf : counts.reading > 0 ? 'reading' : 'want')
  const direction = selected?.direction ?? 'forward'
  const visible = useMemo(
    () =>
      sortBooks(
        matching.filter((b) => b.shelf === shelf),
        sort,
        shelf,
      ),
    [matching, sort, shelf],
  )
  const empty = EMPTY[shelf]

  const selectShelf = (next: Shelf) =>
    setSelected({ shelf: next, direction: SHELVES.indexOf(next) > SHELVES.indexOf(shelf) ? 'forward' : 'back' })

  // Horizontal swipe over the list moves to the neighbouring shelf; vertical drags stay with the list.
  const swipe = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-SWIPE_SLOP, SWIPE_SLOP],
    failOffsetY: [-SWIPE_SLOP, SWIPE_SLOP],
    onDeactivate: (event) => {
      if (event.canceled) return
      const step =
        event.translationX < -SWIPE_DISTANCE || event.velocityX < -SWIPE_VELOCITY
          ? 1
          : event.translationX > SWIPE_DISTANCE || event.velocityX > SWIPE_VELOCITY
            ? -1
            : 0
      const next = SHELVES[SHELVES.indexOf(shelf) + step]
      if (step === 0 || next === undefined) return
      haptic.tick()
      selectShelf(next)
    },
  })

  return (
    <Screen
      title="Mis libros"
      trailing={
        // A labelled action: a bare ⇅ icon next to the sort chips read as "sort".
        <Button
          label="Importar"
          variant="text"
          icon="import_export"
          accessibilityHint="Abre Importar y exportar"
          onPress={() => router.push('/transfer')}
        />
      }
      below={
        <View style={styles.group}>
          <Tabs
            accessibilityLabel="Estante"
            value={shelf}
            onChange={selectShelf}
            options={SHELVES.map((value) => ({ value, label: SHELF_LABEL[value], count: counts[value] }))}
          />
        </View>
      }
    >
      <GestureDetector gesture={swipe}>
        <Animated.View key={shelf} entering={enterFromSide(direction)} style={styles.flex}>
          <ShelfList
            books={visible}
            tools={
              books.length > 0 ? (
                <View style={styles.tools}>
                  <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar en mis libros" />
                  <MenuChip
                    label="Ordenar por"
                    value={sort}
                    onChange={setSort}
                    options={(Object.keys(BOOK_SORT_LABEL) as BookSort[]).map((value) => ({
                      value,
                      label: BOOK_SORT_LABEL[value],
                    }))}
                  />
                </View>
              ) : undefined
            }
            empty={
              searching ? (
                <EmptyState
                  icon="search"
                  title="Nada coincide"
                  body={`No hay libros en ${SHELF_LABEL[shelf]} con “${query.trim()}”. Mira los otros estantes o prueba con otro nombre.`}
                />
              ) : (
                <EmptyState
                  icon={empty.icon}
                  title={empty.title}
                  body={empty.body}
                  action={<Button label="Buscar libros" variant="tonal" icon="search" onPress={() => router.navigate('/search')} />}
                />
              )
            }
          />
        </Animated.View>
      </GestureDetector>
    </Screen>
  )
}

/** One shelf's books; the search and sort tools scroll away with it to give the list the room. */
function ShelfList({ books, tools, empty }: { books: Book[]; tools: ReactElement | undefined; empty: ReactElement }) {
  const router = useRouter()
  const { inset, onScroll, reset } = useScreenScroll()
  // Each shelf mounts a fresh list at the top: the bar expands again to match.
  useEffect(reset, [reset])

  return (
    <Animated.FlatList
      data={books}
      keyExtractor={(item) => item.id}
      onScroll={onScroll}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      style={{ marginTop: -inset }}
      contentContainerStyle={[styles.list, { paddingTop: inset }]}
      ListHeaderComponent={tools}
      ListEmptyComponent={empty}
      renderItem={({ item }) => {
        const progress = item.shelf === 'reading' ? readingProgress(item) : null
        return (
          <BookRow
            book={item}
            onPress={() => router.push({ pathname: '/book/[id]', params: { id: item.id } })}
            meta={
              progress !== null ? (
                <ProgressBar value={progress} label={pageLabel(item)} style={styles.rowProgress} />
              ) : item.rating !== null ? (
                <RatingStars value={item.rating} size={16} />
              ) : null
            }
          />
        )
      }}
    />
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { paddingBottom: spacing.xs },
  tools: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  list: { paddingBottom: spacing.xxl },
  rowProgress: { marginTop: spacing.sm, maxWidth: 160 },
})
