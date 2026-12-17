import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { filterBooks, SHELF_LABEL } from '@/library/book'
import { BookCheckRow } from '@/library/BookCheckRow'
import { useBooks, useCollections } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { SearchBar } from '@/ui/SearchBar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

const byTitle = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

/** Ticks which books of the library belong to a collection. */
export default function CollectionBooksScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const collections = useCollections()
  const books = useBooks()
  const [query, setQuery] = useState('')
  const [before] = useState<ReadonlySet<string>>(() => new Set(collections.get(id)?.bookIds))
  const [selected, setSelected] = useState(before)
  const visible = useMemo(() => [...filterBooks(books, query)].sort((a, b) => byTitle.compare(a.title, b.title)), [books, query])

  const add = [...selected].filter((bookId) => !before.has(bookId))
  const remove = [...before].filter((bookId) => !selected.has(bookId))
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/collections'))

  const toggle = (bookId: string) => {
    haptic.toggle()
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(bookId)) next.add(bookId)
      return next
    })
  }

  const save = () => {
    collections.changeBooks(id, { add, remove })
    haptic.confirm()
    goBack()
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        title="Elegir libros"
        onBack={goBack}
        scrollY={scrollY}
        trailing={add.length + remove.length > 0 ? <Button label="Guardar" variant="text" onPress={save} /> : undefined}
      />
      <Animated.FlatList
        data={visible}
        keyExtractor={(book) => book.id}
        extraData={selected}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
        ListHeaderComponent={
          <View style={styles.search}>
            <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar en mis libros" />
          </View>
        }
        ListEmptyComponent={
          <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.empty}>
            {query.trim() ? `No hay libros con “${query.trim()}”.` : 'Tu biblioteca está vacía.'}
          </Text>
        }
        renderItem={({ item }) => (
          <BookCheckRow book={item} checked={selected.has(item.id)} onToggle={toggle} detail={SHELF_LABEL[item.shelf]} />
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  empty: { padding: spacing.xl, textAlign: 'center' },
})
