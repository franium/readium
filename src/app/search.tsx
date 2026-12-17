import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { SHELF_LABEL, type BookInfo } from '@/library/book'
import { BookRow } from '@/library/BookRow'
import { useBooks, useLibrary } from '@/library/LibraryProvider'
import { useBookSearch } from '@/search/useBookSearch'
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

/** Finds new books online. Opens ready to type, since its button sits at the far top corner. */
export default function SearchScreen() {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const { state, retry } = useBookSearch(query)

  return (
    <Screen
      below={
        <View style={styles.searchBar}>
          <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={close} />
          <View style={styles.flex}>
            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder="Título, autor o ISBN"
              autoFocus
              onScan={() => router.push('/scan')}
            />
          </View>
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
      ) : state.status === 'loading' ? (
        <View style={styles.center}>
          <LoadingIndicator label="Buscando libros" />
        </View>
      ) : state.status === 'error' ? (
        <EmptyState
          icon="cloud_off"
          title="No se pudo buscar"
          body="Revisa tu conexión e inténtalo de nuevo. Tu biblioteca sigue disponible sin conexión."
          action={<Button label="Reintentar" variant="tonal" icon="search" onPress={retry} />}
        />
      ) : state.results.length === 0 ? (
        <EmptyState
          icon="menu_book"
          title="Sin resultados"
          body={`No encontramos libros para “${state.query}”. Prueba con otro título o solo el apellido del autor.`}
        />
      ) : (
        <Results results={state.results} />
      )}
    </Screen>
  )
}

function Results({ results }: { results: BookInfo[] }) {
  const theme = useTheme()
  const library = useLibrary()
  const books = useBooks()
  const showSnackbar = useSnackbar()
  const { inset, onScroll } = useScreenScroll()
  const savedShelf = new Map(books.map((b) => [b.id, b.shelf]))

  return (
    <Animated.View entering={fadeIn()} style={styles.flex}>
      <Animated.FlatList
        data={results}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ marginTop: -inset }}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, { paddingTop: inset + spacing.sm }]}
        renderItem={({ item }) => {
          const shelf = savedShelf.get(item.id)
          return (
            <BookRow
              book={item}
              meta={
                shelf ? (
                  <View style={styles.saved}>
                    <Icon name="bookmark_added" size={16} color={theme.primary} />
                    <Text variant="labelMedium" color={theme.primary}>
                      {SHELF_LABEL[shelf]}
                    </Text>
                  </View>
                ) : null
              }
              trailing={
                shelf ? null : (
                  <IconButton
                    icon="bookmark_add"
                    variant="tonal"
                    accessibilityLabel={`Añadir ${item.title} a Por leer`}
                    onPress={() => {
                      library.add(item, 'want')
                      showSnackbar('Añadido a Por leer', {
                        label: 'Deshacer',
                        onPress: () => library.remove(item.id),
                      })
                    }}
                  />
                )
              }
            />
          )
        }}
      />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: spacing.xs, paddingRight: spacing.gutter, paddingVertical: spacing.sm },
  center: { alignItems: 'center', paddingTop: spacing.xxl * 2 },
  list: { paddingBottom: 120 },
  saved: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
})
