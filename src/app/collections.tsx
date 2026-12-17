import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Book } from '@/library/book'
import { BookGroupRow } from '@/library/BookGroupRow'
import { CollectionNameDialog } from '@/library/CollectionNameDialog'
import { useBooks, useCollectionList } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** The reader's own groups of books. */
export default function CollectionsScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const collections = useCollectionList()
  const books = useBooks()
  const byId = useMemo(() => new Map(books.map((book) => [book.id, book])), [books])
  const [creating, setCreating] = useState(false)
  const open = (id: string) => router.push({ pathname: '/collection/[id]', params: { id } })

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        title="Colecciones"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/library'))}
        scrollY={scrollY}
        trailing={
          collections.length > 0 ? (
            <IconButton icon="add" accessibilityLabel="Nueva colección" onPress={() => setCreating(true)} />
          ) : undefined
        }
      />
      <Animated.FlatList
        data={collections}
        keyExtractor={(collection) => collection.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
        ListEmptyComponent={
          <EmptyState
            icon="collections_bookmark"
            title="Agrupa tus libros a tu manera"
            body="Una saga, los que quieres releer, los del verano… Un libro puede estar en varias colecciones sin salir de su estante."
            action={<Button label="Crear una colección" icon="add" onPress={() => setCreating(true)} />}
          />
        }
        renderItem={({ item }) => {
          const inside = item.bookIds.map((id) => byId.get(id)).filter((book): book is Book => book !== undefined)
          const count = inside.length === 1 ? '1 libro' : `${inside.length} libros`
          return (
            <BookGroupRow
              name={item.name}
              detail={count}
              covers={inside.slice(-3).reverse()}
              icon="collections_bookmark"
              onPress={() => open(item.id)}
            />
          )
        }}
      />
      {creating ? (
        <CollectionNameDialog onClose={() => setCreating(false)} onDone={(collection) => open(collection.id)} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({ flex: { flex: 1 } })
