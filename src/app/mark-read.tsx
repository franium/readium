import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { canFinishInYear } from '@/library/book'
import { BookCheckRow } from '@/library/BookCheckRow'
import { useBooks, useLibrary } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'

/** Ticks the undated books of Leídos that were read this year, all at once. */
export default function MarkReadScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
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
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
        <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={() => router.back()} />
        <Text variant="titleLarge" accessibilityRole="header">
          Leídos en {year}
        </Text>
      </View>
      <FlatList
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
  },
  header: { paddingHorizontal: spacing.lg, gap: spacing.xs, paddingBottom: spacing.xs },
  alignStart: { alignSelf: 'flex-start', marginLeft: -spacing.md },
  empty: { padding: spacing.xl, textAlign: 'center' },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
})
