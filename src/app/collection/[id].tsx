import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import type { Book } from '@/library/book'
import { CollectionNameDialog } from '@/library/CollectionNameDialog'
import { GroupDetail } from '@/library/GroupDetail'
import { useBooks, useCollectionList, useCollections } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { useSnackbar } from '@/ui/Snackbar'
import { useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** One collection and its books. */
export default function CollectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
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

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/groups', params: { view: 'collections' } }))

  if (!collection) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        <TopBar title="" onBack={goBack} scrollY={scrollY} />
        <View style={styles.flex}>
          <EmptyState icon="collections_bookmark" title="Esta colección ya no existe" />
        </View>
        <PageNavigationBar active="groups" />
      </View>
    )
  }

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
      <GroupDetail
        kind="collection"
        name={collection.name}
        books={inside}
        onBack={goBack}
        onAdd={() => router.push({ pathname: '/collection-books', params: { id: collection.id } })}
        actions={
          <>
            <Button label="Cambiar el nombre" variant="text" icon="edit" onPress={() => setRenaming(true)} />
            <Button label="Eliminar la colección" variant="text" icon="delete" onPress={remove} />
          </>
        }
      />
      {renaming ? <CollectionNameDialog collection={collection} onClose={() => setRenaming(false)} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({ flex: { flex: 1 } })
