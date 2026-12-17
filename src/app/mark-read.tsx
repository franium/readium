import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { canFinishInYear } from '@/library/book'
import { BookCheckRow } from '@/library/BookCheckRow'
import { useBooks, useLibrary } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** Ticks the undated books of Leídos that were read this year, all at once. */
export default function MarkReadScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const library = useLibrary()
  const books = useBooks()
  const showSnackbar = useSnackbar()
  const [year] = useState(() => new Date().getFullYear())
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const undated = useMemo(
    () => books.filter((book) => canFinishInYear(book, year)).sort((a, b) => b.addedAt - a.addedAt),
    [books, year],
  )
  const count = selected.size
  const allChecked = undated.length > 0 && undated.every((book) => selected.has(book.id))

  const toggle = (id: string) => {
    haptic.toggle()
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    haptic.toggle()
    setSelected(allChecked ? new Set() : new Set(undated.map((book) => book.id)))
  }

  const confirm = () => {
    const before = library.markReadInYear([...selected], year)
    haptic.confirm()
    showSnackbar(before.length === 1 ? `1 libro leído en ${year}.` : `${before.length} libros leídos en ${year}.`, {
      label: 'Deshacer',
      onPress: () => library.restoreMany(before),
    })
    router.back()
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar title={`Leídos en ${year}`} onBack={() => router.back()} scrollY={scrollY} />
      <Animated.FlatList
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        data={undated}
        keyExtractor={(book) => book.id}
        extraData={selected}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        ListHeaderComponent={
          undated.length > 0 ? (
            <View style={styles.header}>
              <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
                Marca los que leíste este año. Se guarda solo el año; el día exacto lo puedes poner en la ficha de cada libro.
              </Text>
              <Button
                label={allChecked ? 'Desmarcar todos' : `Marcar todos (${undated.length})`}
                variant="text"
                icon="done_all"
                onPress={toggleAll}
                style={styles.alignStart}
              />
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.empty}>
            Todos tus libros leídos ya tienen fecha.
          </Text>
        }
        renderItem={({ item }) => <BookCheckRow book={item} checked={selected.has(item.id)} onToggle={toggle} />}
      />
      {count > 0 ? (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.md, backgroundColor: theme.surfaceContainer }]}>
          <Button
            label={count === 1 ? `Marcar 1 libro en ${year}` : `Marcar ${count} libros en ${year}`}
            icon="check"
            size="large"
            onPress={confirm}
          />
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: spacing.gutter, gap: spacing.xs, paddingBottom: spacing.xs },
  alignStart: { alignSelf: 'flex-start', marginLeft: -spacing.md },
  empty: { padding: spacing.xl, textAlign: 'center' },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.gutter, paddingTop: spacing.md },
})
