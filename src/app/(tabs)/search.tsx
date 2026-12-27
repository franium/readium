import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router'
import type { BottomTabNavigationProp } from 'expo-router/tabs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View, type TextInputInstance } from 'react-native'
import Animated from 'react-native-reanimated'
import { savedCopies, SHELF_LABEL, type BookInfo, type Shelf } from '@/library/book'
import { BookRow } from '@/library/BookRow'
import { useBooks, useLibrary, useSearchRatings } from '@/library/LibraryProvider'
import { toIsbn13 } from '@/search/isbn'
import { averageText, type CommunityRating } from '@/search/community-rating'
import { knownAuthorsFirst } from '@/search/known-authors'
import { useBookSearch } from '@/search/useBookSearch'
import { useResultRatings } from '@/search/useCommunityRating'
import { hasNoCover, useMissingCover } from '@/search/useMissingCover'
import { Appear } from '@/ui/Appear'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { fadeIn } from '@/ui/motion'
import { Screen, useScreenScroll } from '@/ui/Screen'
import { SearchBar } from '@/ui/SearchBar'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'

/** The keyboard does not come up for a field whose tab is still being put back on the window. */
const FOCUS_DELAY_MS = 150

function openKeyboard(input: TextInputInstance | null) {
  // Closing the keyboard with Back leaves the field focused, and focusing it again would do nothing.
  if (input?.isFocused()) input.blur()
  input?.focus()
}

/** Finds new books online. Ready to type when opened for a new search, or on a second tap of its tab. */
export default function SearchScreen() {
  const router = useRouter()
  const navigation = useNavigation<BottomTabNavigationProp<Record<string, object | undefined>>>()
  const input = useRef<TextInputInstance>(null)
  // See `newSearch`. Text shared from another app arrives already turned into a search.
  const { q, at } = useLocalSearchParams<{ q?: string; at?: string }>()
  const [query, setQuery] = useState(q ?? '')
  const [request, setRequest] = useState(at)
  if (at !== request) {
    setRequest(at)
    setQuery(q ?? '')
  }
  useEffect(() => {
    if (!at || q) return
    const timer = setTimeout(() => openKeyboard(input.current), FOCUS_DELAY_MS)
    return () => clearTimeout(timer)
  }, [at, q])
  useEffect(
    () =>
      navigation.addListener('tabPress', () => {
        if (navigation.isFocused()) openKeyboard(input.current)
      }),
    [navigation],
  )
  const { state, retry } = useBookSearch(query)

  return (
    <Screen
      title="Buscar"
      below={
        <View style={styles.searchBar}>
          <SearchBar
            ref={input}
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar libros nuevos"
            onScan={() => router.push('/scan')}
          />
        </View>
      }
    >
      {state.status === 'idle' ? (
        <EmptyState
          icon="search"
          title="Encuentra tu próximo libro"
          body="Escribe un título, un autor o un ISBN, o escanea el código de barras. Lo que guardes queda en tu teléfono."
          action={<Button label="Escanear código" variant="tonal" icon="barcode_scanner" onPress={() => router.push('/scan')} />}
        />
      ) : state.status === 'loading' && state.previous ? (
        // The last results stay while the new ones come: the list does not blink at every letter.
        <Results results={state.previous.results} query={state.previous.query} searching />
      ) : state.status === 'loading' ? (
        <View style={styles.center}>
          <LoadingIndicator label="Buscando libros" />
        </View>
      ) : state.status === 'error' ? (
        <EmptyState
          icon="cloud_off"
          title="No se pudo buscar"
          body="Revisa tu conexión e inténtalo de nuevo. Tu biblioteca sigue disponible sin conexión."
          action={
            <View style={styles.errorActions}>
              <Button label="Reintentar" variant="tonal" icon="search" onPress={retry} />
              <AddByHand query={state.query} />
            </View>
          }
        />
      ) : state.results.length === 0 ? (
        <EmptyState
          icon="menu_book"
          title="Sin resultados"
          body={`No encontramos libros para “${state.query}”. Prueba con otro título o solo el apellido del autor, o añádelo tú.`}
          action={<AddByHand query={state.query} prominent />}
        />
      ) : (
        <Results results={state.results} query={state.query} />
      )}
    </Screen>
  )
}

/** For a book that no catalogue has: what was searched comes already typed. */
function AddByHand({ query, prominent = false }: { query: string; prominent?: boolean }) {
  const router = useRouter()
  const isbn = toIsbn13(query.replace(/^isbn:/i, ''))
  return (
    <Button
      label="Añadirlo a mano"
      variant={prominent ? 'tonal' : 'text'}
      icon="edit"
      onPress={() => router.push({ pathname: '/edit-book', params: isbn ? { isbn } : { title: query } })}
    />
  )
}

const VIEWABILITY = { itemVisiblePercentThreshold: 50 }

function Results({ results, query, searching = false }: { results: BookInfo[]; query: string; searching?: boolean }) {
  const theme = useTheme()
  const books = useBooks()
  const library = useLibrary()
  const { inset, onScroll } = useScreenScroll()
  const [showRatings] = useSearchRatings()
  const [visible, setVisible] = useState<string[]>([])
  // FlatList does not accept a different callback later.
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item: BookInfo }[] }) => setVisible(viewableItems.map(({ item }) => item.id)),
    [],
  )
  const ratingOf = useResultRatings(results, { enabled: showRatings, searching, visible })
  // With the library as it was when they came: adding one of them must not move the list under the finger.
  const ordered = useMemo(() => knownAuthorsFirst(results, library.getSnapshot(), query), [results, library, query])
  // By book and not by id: the copy saved may come from another catalogue or from Goodreads.
  const copies = useMemo(() => savedCopies(books, results), [books, results])

  return (
    <Appear entering={fadeIn()} style={styles.flex}>
      <Animated.FlatList
        showsVerticalScrollIndicator={false}
        data={ordered}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        style={{ marginTop: -inset }}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingTop: inset + spacing.sm }, searching && styles.stale]}
        accessibilityState={{ busy: searching }}
        ListFooterComponent={
          <View style={styles.footer}>
            <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
              ¿No está el tuyo?
            </Text>
            <AddByHand query={query} />
          </View>
        }
        renderItem={({ item }) => <ResultRow result={item} shelf={copies.get(item.id)?.shelf} rating={ratingOf(item.id)} />}
      />
    </Appear>
  )
}

type ResultRowProps = { result: BookInfo; shelf: Shelf | undefined; rating: CommunityRating | null }

function ResultRow({ result, shelf, rating }: ResultRowProps) {
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const book = useMissingCover(result)
  // A book with no cover anywhere is left out; it can still be added by hand.
  if (hasNoCover(book)) return null
  return (
    <BookRow
      book={book}
      meta={
        shelf || rating ? (
          <View style={styles.meta}>
            {rating ? (
              <View style={styles.metaItem}>
                <Icon name="star" size={16} filled color={theme.primary} />
                <Text variant="labelMedium" color={theme.onSurfaceVariant}>
                  {averageText(rating)}
                </Text>
              </View>
            ) : null}
            {shelf ? (
              <View style={styles.metaItem}>
                <Icon name="bookmark_added" size={16} color={theme.primary} />
                <Text variant="labelMedium" color={theme.primary}>
                  {SHELF_LABEL[shelf]}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null
      }
      metaLabel={[rating && `valoración ${averageText(rating)} de 5`, shelf && SHELF_LABEL[shelf]].filter(Boolean).join(', ')}
      trailing={
        shelf ? null : (
          <IconButton
            icon="bookmark_add"
            variant="tonal"
            accessibilityLabel={`Añadir ${book.title} a Por leer`}
            onPress={() => {
              library.add(book, 'want')
              showSnackbar('Añadido a Por leer', {
                label: 'Deshacer',
                onPress: () => library.remove(book.id),
              })
            }}
          />
        )
      }
    />
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchBar: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  center: { alignItems: 'center', paddingTop: spacing.xxl * 2 },
  list: { paddingBottom: 120 },
  // Dimmed while they are being replaced.
  stale: { opacity: 0.55 },
  errorActions: { alignItems: 'center', gap: spacing.sm },
  footer: { alignItems: 'center', paddingTop: spacing.lg },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
})
