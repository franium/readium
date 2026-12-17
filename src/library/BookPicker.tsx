import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { SearchBar } from '@/ui/SearchBar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { filterBooks, SHELF_LABEL, type Book } from './book'
import { BookCheckRow } from './BookCheckRow'
import { useBooks } from './LibraryProvider'

const byTitle = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
const NO_IDS: readonly string[] = []

type Props = {
  title: string
  /** The books ticked when it opens. */
  initial?: readonly string[]
  /** Extra line of each book. */
  detail?: (book: Book) => string
  onBack: () => void
  /** What changed, in the order the books were ticked. */
  onSave: (changes: { add: string[]; remove: string[] }) => void
}

/** A page to tick books of the library. */
export function BookPicker({ title, initial = NO_IDS, detail = (book) => SHELF_LABEL[book.shelf], onBack, onSave }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const [query, setQuery] = useState('')
  const [before] = useState<ReadonlySet<string>>(() => new Set(initial))
  const [selected, setSelected] = useState(before)
  const visible = useMemo(() => [...filterBooks(books, query)].sort((a, b) => byTitle.compare(a.title, b.title)), [books, query])

  const add = [...selected].filter((bookId) => !before.has(bookId))
  const remove = [...before].filter((bookId) => !selected.has(bookId))

  const toggle = (bookId: string) => {
    haptic.toggle()
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(bookId)) next.add(bookId)
      return next
    })
  }

  const save = () => {
    haptic.confirm()
    onSave({ add, remove })
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        title={title}
        onBack={onBack}
        scrollY={scrollY}
        trailing={add.length + remove.length > 0 ? <Button label="Guardar" variant="text" onPress={save} /> : undefined}
      />
      <Animated.FlatList
        showsVerticalScrollIndicator={false}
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
          <BookCheckRow book={item} checked={selected.has(item.id)} onToggle={toggle} detail={detail(item)} />
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  empty: { padding: spacing.xl, textAlign: 'center' },
})
