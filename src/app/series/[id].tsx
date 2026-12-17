import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { BookGrid } from '@/library/BookGrid'
import { useBooks, useLibrary } from '@/library/LibraryProvider'
import { SERIES_NAME_MAX, seriesGroups, seriesId, volumeLabel } from '@/library/series'
import { EmptyState } from '@/ui/EmptyState'
import { FieldDialog } from '@/ui/FieldDialog'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** One saga, its volumes in reading order. */
export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const library = useLibrary()
  const group = useMemo(() => seriesGroups(books).find((g) => g.id === id), [books, id])
  const [renaming, setRenaming] = useState(false)

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        title={group?.name ?? ''}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/series'))}
        scrollY={scrollY}
        trailing={
          group ? <IconButton icon="edit" accessibilityLabel="Cambiar el nombre" onPress={() => setRenaming(true)} /> : undefined
        }
      />
      <BookGrid
        books={group?.books ?? []}
        caption={(book) => (book.series ? volumeLabel(book.series) : null)}
        onScroll={onScroll}
        empty={<EmptyState icon="auto_stories" title="Esta serie ya no tiene libros" />}
      />
      {renaming && group ? (
        <FieldDialog
          title="Cambiar el nombre"
          supporting="Se cambia en todos los libros de la serie."
          initial={group.name}
          input={{ maxLength: SERIES_NAME_MAX, autoCapitalize: 'sentences' }}
          validate={(name) => (seriesId(name) === '' ? 'Escribe un nombre.' : null)}
          onSubmit={(name) => {
            haptic.confirm()
            setRenaming(false)
            library.renameSeries(group.id, name)
            // The name is the address of this screen.
            router.setParams({ id: seriesId(name) })
          }}
          onDismiss={() => setRenaming(false)}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({ flex: { flex: 1 } })
