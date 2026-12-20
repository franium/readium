import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactElement } from 'react'
import { BackHandler, ScrollView, Share, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, { useReducedMotion } from 'react-native-reanimated'
import {
  BOOK_SORT_LABEL,
  bookMatch,
  filterBooks,
  SHELF_LABEL,
  MAIN_SHELVES,
  SHELVES,
  shelfCounts,
  sortBooks,
  type Book,
  type BookSort,
  type Shelf,
} from '@/library/book'
import { GridItem, gridRow, useGridColumns } from '@/library/BookGrid'
import { BookRow } from '@/library/BookRow'
import { ReadingBookCard } from '@/library/ReadingBookCard'
import { useBooks, useLibrary, useLibraryView } from '@/library/LibraryProvider'
import { librarySelection } from '@/library/selection'
import { commonTopics, TOPIC_LABEL, TOPICS, type Topic } from '@/library/topics'
import { wishListText } from '@/library/wish-list'
import { Button } from '@/ui/Button'
import { ConfirmDialog, Dialog } from '@/ui/Dialog'
import { EmptyState } from '@/ui/EmptyState'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import type { IconName } from '@/ui/Icon'
import { enterFromSide, enterUp, exitDown, fadeIn, reflow } from '@/ui/motion'
import { IconButton } from '@/ui/IconButton'
import { MenuChip } from '@/ui/Menu'
import { Screen, useScreenScroll } from '@/ui/Screen'
import { SearchBar } from '@/ui/SearchBar'
import { useSnackbar } from '@/ui/Snackbar'
import { Tabs } from '@/ui/Tabs'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { useNow } from '@/ui/useNow'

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
  dropped: {
    icon: 'bookmark',
    title: 'Nada por aquí',
    body: 'Los libros que dejes a medias esperan aquí, por si un día los retomas.',
  },
}

const ALL_TOPICS = 'all'
/** Topics one tap away; the rest are in the Temas menu. */
const TOPIC_CHIPS = 4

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
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<BookSort>('date')
  const [topic, setTopic] = useState<Topic | typeof ALL_TOPICS>(ALL_TOPICS)
  const [onlyWanted, setOnlyWanted] = useState(false)
  const [selected, setSelected] = useState<{ shelf: Shelf; direction: 'forward' | 'back' } | null>(null)
  // A new shelf link (from Inicio) wins over the last manual choice.
  const [linkedShelf, setLinkedShelf] = useState(params.shelf)
  if (params.shelf !== linkedShelf) {
    setLinkedShelf(params.shelf)
    setSelected(null)
  }
  const shelf: Shelf =
    selected?.shelf ?? (isShelf(params.shelf) ? params.shelf : books.some((b) => b.shelf === 'reading') ? 'reading' : 'want')
  // Only the topics of the shelf on screen: a chip with nothing behind it would empty the list.
  const shelfBooks = useMemo(() => books.filter((b) => b.shelf === shelf), [books, shelf])
  const topics = useMemo(() => TOPICS.filter((t) => shelfBooks.some((b) => b.topics?.includes(t))), [shelfBooks])
  const mainTopics = useMemo(() => commonTopics(shelfBooks, TOPIC_CHIPS), [shelfBooks])
  // The wish list is a part of Por leer; the chip shows only while it has something.
  const hasWanted = shelf === 'want' && shelfBooks.some((b) => b.wanted)
  const wantedOnly = onlyWanted && hasWanted
  // The last book of the chosen topic may have just left it, or it is not on this shelf.
  const activeTopic = topic !== ALL_TOPICS && topics.includes(topic) ? topic : ALL_TOPICS
  const matching = useMemo(
    () => filterBooks(books, query).filter((b) => activeTopic === ALL_TOPICS || b.topics?.includes(activeTopic)),
    [books, query, activeTopic],
  )
  const searching = query.trim() !== '' || activeTopic !== ALL_TOPICS
  // While searching, counts show where the matches are.
  const counts = useMemo(() => shelfCounts(searching ? matching : books), [searching, matching, books])
  const direction = selected?.direction ?? 'forward'
  // Dejados takes room only once there is something in it.
  const shelves = shelf === 'dropped' || books.some((b) => b.shelf === 'dropped') ? SHELVES : MAIN_SHELVES
  const visible = useMemo(
    () =>
      sortBooks(
        matching.filter((b) => b.shelf === shelf && (!wantedOnly || b.wanted)),
        sort,
        shelf,
      ),
    [matching, sort, shelf, wantedOnly],
  )
  const [view, setView] = useLibraryView()
  // What is being read is a few books, each with a card of its own.
  const asGrid = view === 'grid' && shelf !== 'reading'
  const empty = EMPTY[shelf]
  const chosen = useSyncExternalStore(librarySelection.subscribe, librarySelection.get)
  const choosing = chosen !== null
  useFocusEffect(
    useCallback(() => {
      if (!choosing) return
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        librarySelection.clear()
        return true
      })
      return () => back.remove()
    }, [choosing]),
  )

  const removeBooks = (ids: readonly string[]) => {
    const removed = library.removeMany(ids)
    librarySelection.clear()
    showSnackbar(removed.length === 1 ? 'Libro eliminado' : `${removed.length} libros eliminados`, {
      label: 'Deshacer',
      onPress: () => library.restoreMany(removed),
    })
  }
  // Undo is enough for one book; "Todos" is one tap away from losing the whole library.
  const [confirming, setConfirming] = useState(false)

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
      const next = shelves[shelves.indexOf(shelf) + step]
      if (step === 0 || next === undefined) return
      haptic.tick()
      selectShelf(next)
    },
  })

  return (
    <Screen
      title={!choosing ? 'Biblioteca' : chosen.length === 0 ? 'Elige libros' : chosen.length === 1 ? '1 libro' : `${chosen.length} libros`}
      trailing={
        choosing ? (
          <Animated.View key="choosing" entering={fadeIn()} style={styles.actions}>
            <Button label="Todos" variant="text" onPress={() => librarySelection.add(visible.map((b) => b.id))} />
            {chosen.length > 0 ? (
              <IconButton icon="delete" accessibilityLabel="Eliminar de mi biblioteca" onPress={() => (chosen.length === 1 ? removeBooks(chosen) : setConfirming(true))} />
            ) : null}
            <IconButton icon="close" accessibilityLabel="Dejar de elegir" onPress={librarySelection.clear} />
          </Animated.View>
        ) : (
          <View style={styles.add}>
            <IconButton icon="add" variant="filled" accessibilityLabel="Añadir un libro" onPress={() => router.push('/search')} />
          </View>
        )
      }
      below={
        <View style={styles.group}>
          <Tabs
            accessibilityLabel="Estante"
            value={shelf}
            onChange={selectShelf}
            options={shelves.map((value) => ({ value, label: SHELF_LABEL[value], count: counts[value] }))}
          />
        </View>
      }
    >
      <GestureDetector gesture={swipe}>
        <Animated.View key={shelf} entering={enterFromSide(direction)} style={styles.flex}>
          <ShelfList
            books={visible}
            chosen={chosen}
            asGrid={asGrid}
            groups={books.length > 0 && !choosing ? <GroupLinks /> : undefined}
            query={query}
            tools={
              // Nothing to find or sort on an empty shelf, unless a search is what emptied it.
              searching || counts[shelf] > 0 ? (
                <View style={styles.tools}>
                  <View style={styles.searchRow}>
                    <View style={styles.flex}>
                      <SearchBar value={query} onChangeText={setQuery} placeholder="Título, autor, notas o citas" />
                    </View>
                    {shelf === 'reading' ? null : (
                      <IconButton
                        icon={asGrid ? 'view_list' : 'grid_view'}
                        accessibilityLabel={asGrid ? 'Ver como lista' : 'Ver portadas'}
                        onPress={() => setView(asGrid ? 'list' : 'grid')}
                      />
                    )}
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.chipRow}
                    contentContainerStyle={styles.chips}
                  >
                    <MenuChip
                      label="Ordenar por"
                      value={sort}
                      onChange={setSort}
                      options={(Object.keys(BOOK_SORT_LABEL) as BookSort[]).map((value) => ({
                        value,
                        label: BOOK_SORT_LABEL[value],
                      }))}
                    />
                    {hasWanted ? (
                      <FilterChip
                        role="checkbox"
                        label="Lista de deseos"
                        selected={wantedOnly}
                        onPress={() => setOnlyWanted(!wantedOnly)}
                      />
                    ) : null}
                    {/* The wish list goes out as text, for whoever asks what to give. */}
                    {wantedOnly ? (
                      <FilterChip
                        role="button"
                        icon="share"
                        label="Compartir lista"
                        selected={false}
                        onPress={() => void Share.share({ message: wishListText(books) }).catch(() => undefined)}
                      />
                    ) : null}
                    {topics.length > 0 ? (
                      <MenuChip
                        label="Tema"
                        icon="category"
                        value={activeTopic}
                        onChange={setTopic}
                        options={[
                          { value: ALL_TOPICS, label: 'Todos', chip: 'Temas' },
                          ...topics.map((value) => ({ value, label: TOPIC_LABEL[value] })),
                        ]}
                      />
                    ) : null}
                    {mainTopics.map((value) => (
                      <FilterChip
                        key={value}
                        role="checkbox"
                        label={TOPIC_LABEL[value]}
                        selected={activeTopic === value}
                        onPress={() => setTopic(activeTopic === value ? ALL_TOPICS : value)}
                      />
                    ))}
                    {choosing || visible.length === 0 ? null : (
                      <FilterChip role="button" label="Seleccionar" selected={false} onPress={() => librarySelection.start()} />
                    )}
                  </ScrollView>
                </View>
              ) : undefined
            }
            empty={
              searching ? (
                <EmptyState
                  icon="search"
                  title="Nada coincide"
                  body={
                    query.trim()
                      ? `No hay libros en ${SHELF_LABEL[shelf]} con “${query.trim()}”. Mira los otros estantes o prueba con otro nombre.`
                      : `No hay libros de este tema en ${SHELF_LABEL[shelf]}. Mira los otros estantes.`
                  }
                />
              ) : (
                <EmptyState
                  icon={empty.icon}
                  title={empty.title}
                  body={empty.body}
                  action={<Button label="Buscar libros" variant="tonal" icon="search" onPress={() => router.push('/search')} />}
                />
              )
            }
          />
        </Animated.View>
      </GestureDetector>
      {choosing && chosen.length > 0 ? <SelectionBar chosen={chosen} /> : null}
      {confirming && chosen ? (
        <ConfirmDialog
          title={`¿Eliminar ${chosen.length} libros?`}
          supporting="Se borran de tu biblioteca con sus notas, fechas y puntuaciones."
          confirmLabel="Eliminar"
          onConfirm={() => {
            setConfirming(false)
            removeBooks(chosen)
          }}
          onDismiss={() => setConfirming(false)}
        />
      ) : null}
    </Screen>
  )
}

/** The other two ways to look at the library, whatever the shelf. */
function GroupLinks() {
  const router = useRouter()
  return (
    <View style={styles.groupLinks}>
      <Button label="Series" variant="tonal" icon="auto_stories" onPress={() => router.push('/series')} style={styles.selectionAction} />
      <Button label="Colecciones" variant="tonal" icon="collections_bookmark" onPress={() => router.push('/collections')} style={styles.selectionAction} />
    </View>
  )
}

/** Where the chosen books can go. */
function SelectionBar({ chosen }: { chosen: readonly string[] }) {
  const router = useRouter()
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const [asking, setAsking] = useState(false)
  const year = new Date(useNow()).getFullYear()
  const markRead = (when: number | null) => {
    haptic.confirm()
    setAsking(false)
    const before = library.markRead(chosen, when)
    librarySelection.clear()
    if (before.length === 0) return showSnackbar('Ya estaban en Leídos, con su fecha')
    showSnackbar(`${before.length === 1 ? '1 libro' : `${before.length} libros`} en Leídos`, {
      label: 'Deshacer',
      onPress: () => library.restoreMany(before),
    })
  }
  const assign = (kind: 'series' | 'topics' | 'collection') => router.push({ pathname: '/assign', params: { kind } })
  return (
    <Animated.View entering={enterUp()} exiting={exitDown()} style={[styles.selectionBar, { backgroundColor: theme.surfaceContainer }]}>
      <View style={styles.selectionHeader}>
        <Text variant="labelLarge" color={theme.onSurfaceVariant}>
          Añadir a
        </Text>
        <Button label="Marcar como leídos" variant="text" icon="done_all" onPress={() => setAsking(true)} style={styles.selectionRead} />
      </View>
      <View style={styles.selectionActions}>
        <Button label="Serie" variant="tonal" onPress={() => assign('series')} style={styles.selectionAction} />
        <Button label="Temas" variant="tonal" onPress={() => assign('topics')} style={styles.selectionAction} />
        <Button label="Colección" variant="tonal" onPress={() => assign('collection')} style={styles.selectionAction} />
      </View>
      {asking ? (
        <Dialog
          title={chosen.length === 1 ? '¿Cuándo lo leíste?' : '¿Cuándo los leíste?'}
          supporting="Los que ya están en Leídos con fecha se quedan como están."
          onDismiss={() => setAsking(false)}
        >
          {(leave) => (
            <View style={styles.whenRead}>
              <Button label={`En ${year}, sin día exacto`} variant="tonal" onPress={() => leave(() => markRead(year))} />
              <Button label="No recuerdo cuándo" variant="tonal" onPress={() => leave(() => markRead(null))} />
              <Button label="Cancelar" variant="text" onPress={() => leave(() => setAsking(false))} />
            </View>
          )}
        </Dialog>
      ) : null}
    </Animated.View>
  )
}

const MATCH_WHERE = { notes: 'En tus notas', quote: 'En una cita', series: 'Serie', loan: 'Prestado a' } as const

/** Where a search found the book, when it was not in its title or authors. */
function MatchLine({ book, query }: { book: Book; query: string }) {
  const theme = useTheme()
  const match = bookMatch(book, query)
  if (!match || filterBooks([{ ...book, notes: null, quotes: [], series: null, lentTo: undefined }], query).length > 0) return null
  return (
    <Text variant="bodySmall" color={theme.primary} numberOfLines={2}>
      {MATCH_WHERE[match.where]}: {match.text}
    </Text>
  )
}

/** One shelf's books; the search and sort tools scroll away with it to give the list the room. */
function ShelfList({
  books,
  chosen,
  asGrid,
  groups,
  query,
  tools,
  empty,
}: {
  books: Book[]
  chosen: readonly string[] | null
  asGrid: boolean
  groups: ReactElement | undefined
  /** What the reader is looking for: a row says where it is when it is not in the title. */
  query: string
  tools: ReactElement | undefined
  empty: ReactElement
}) {
  const { inset, onScroll, reset } = useScreenScroll()
  const reduceMotion = useReducedMotion()
  const { columns, coverWidth } = useGridColumns()
  // Each shelf mounts a fresh list at the top: the bar expands again to match.
  useEffect(reset, [reset])

  return (
    <Animated.FlatList
      showsVerticalScrollIndicator={false}
      // A list cannot change its columns in place.
      key={asGrid ? columns : 'list'}
      data={books}
      numColumns={asGrid ? columns : 1}
      columnWrapperStyle={asGrid ? [gridRow, styles.gridRow] : undefined}
      keyExtractor={(item) => item.id}
      extraData={chosen}
      // Reanimated only moves the rows of a single column.
      itemLayoutAnimation={reduceMotion || asGrid ? undefined : reflow}
      onScroll={onScroll}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      style={{ marginTop: -inset }}
      contentContainerStyle={[styles.list, { paddingTop: inset }]}
      ListHeaderComponent={
        <>
          {groups}
          {tools}
        </>
      }
      ListEmptyComponent={empty}
      renderItem={({ item, index }) => {
        const choice = {
          checked: chosen?.includes(item.id),
          onToggle: () => {
            haptic.toggle()
            librarySelection.toggle(item.id)
          },
          onLongPress: () => {
            if (chosen) return
            haptic.tick()
            librarySelection.start(item.id)
          },
        }
        if (asGrid) return <GridItem book={item} width={coverWidth} byline {...choice} />
        if (item.shelf === 'reading') return <ReadingBookCard book={item} highlighted={index === 0} {...choice} />
        return <BookRow book={item} meta={<MatchLine book={item} query={query} />} {...choice} />
      }}
    />
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  gridRow: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  // Solid to its edge, unlike the other icon buttons: the edge is what sits on the gutter.
  add: { marginLeft: spacing.xs, marginRight: spacing.md },
  actions: { flexDirection: 'row', alignItems: 'center' },
  selectionBar: { gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingTop: spacing.md, paddingBottom: spacing.sm },
  // One under the other with large text.
  selectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.md },
  selectionRead: { marginRight: -spacing.md },
  whenRead: { gap: spacing.sm },
  selectionActions: { flexDirection: 'row', gap: spacing.sm },
  selectionAction: { flex: 1, paddingHorizontal: spacing.sm },
  groupLinks: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingTop: spacing.gutter },
  group: { paddingBottom: spacing.xs },
  tools: { gap: spacing.md, paddingHorizontal: spacing.gutter, paddingTop: spacing.gutter, paddingBottom: spacing.sm },
  // Runs off the edges, with room for the chips' 48dp touch targets.
  chipRow: { marginHorizontal: -spacing.gutter, marginVertical: -spacing.sm },
  chips: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  list: { paddingBottom: spacing.xxl },
})
