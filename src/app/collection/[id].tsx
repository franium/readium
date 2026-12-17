import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import type { Book } from '@/library/book'
import { BookGrid } from '@/library/BookGrid'
import { CollectionNameDialog } from '@/library/CollectionNameDialog'
import { useBooks, useCollectionList, useCollections } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** One collection, told by its covers. */
export default function CollectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const store = useCollections()
  const collection = useCollectionList().find((c) => c.id === id)
  const books = useBooks()
  const showSnackbar = useSnackbar()
  const [renaming, setRenaming] = useState(false)
  const bookIds = collection?.bookIds
  const inside = useMemo(() => {
    const byId = new Map(books.map((book) => [book.id, book]))
    return (bookIds ?? []).map((bookId) => byId.get(bookId)).filter((book): book is Book => book !== undefined)
  }, [books, bookIds])

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/collections'))

  if (!collection) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        <TopBar title="" onBack={goBack} scrollY={scrollY} />
        <EmptyState icon="collections_bookmark" title="Esta colección ya no existe" />
      </View>
    )
  }

  const chooseBooks = () => router.push({ pathname: '/collection-books', params: { id: collection.id } })
  const remove = () => {
    store.remove(collection.id)
    goBack()
    showSnackbar('Colección eliminada. Tus libros siguen en su estante.', {
      label: 'Deshacer',
      onPress: () => store.restore(collection),
    })
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        title={collection.name}
        onBack={goBack}
        scrollY={scrollY}
        trailing={
          <>
            <IconButton icon="edit" accessibilityLabel="Cambiar el nombre" onPress={() => setRenaming(true)} />
            <IconButton icon="delete" accessibilityLabel="Eliminar la colección" onPress={remove} />
          </>
        }
      />
      <BookGrid
        books={inside}
        onScroll={onScroll}
        header={
          inside.length > 0 ? (
            <View style={styles.header}>
              <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.flex}>
                {inside.length === 1 ? '1 libro' : `${inside.length} libros`}
              </Text>
              <Button label="Elegir libros" variant="tonal" icon="add" onPress={chooseBooks} />
            </View>
          ) : undefined
        }
        empty={
          <EmptyState
            icon="collections_bookmark"
            title="Aún no tiene libros"
            body="Elige los que quieras de tu biblioteca. También puedes añadirlos desde la ficha de cada libro."
            action={<Button label="Elegir libros" icon="add" onPress={chooseBooks} />}
          />
        }
      />
      {renaming ? <CollectionNameDialog collection={collection} onClose={() => setRenaming(false)} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
})
