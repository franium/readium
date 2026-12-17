import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BookGroupRow } from '@/library/BookGroupRow'
import { useBooks } from '@/library/LibraryProvider'
import { seriesGroups, type SeriesGroup } from '@/library/series'
import { EmptyState } from '@/ui/EmptyState'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

function detail({ books }: SeriesGroup): string {
  const read = books.filter((b) => b.shelf === 'read').length
  const count = books.length === 1 ? '1 libro' : `${books.length} libros`
  if (read === 0) return count
  if (read === books.length) return `${count} · ${read === 1 ? 'leído' : 'todos leídos'}`
  return `${count} · ${read === 1 ? '1 leído' : `${read} leídos`}`
}

/** The sagas in the library, put together on their own. */
export default function SeriesListScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const insets = useSafeAreaInsets()
  const groups = useMemo(() => seriesGroups(books), [books])
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar title="Series" onBack={() => (router.canGoBack() ? router.back() : router.replace('/library'))} scrollY={scrollY} />
      <Animated.FlatList
        data={groups}
        keyExtractor={(group) => group.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
        ListEmptyComponent={
          <EmptyState
            icon="auto_stories"
            title="Tus sagas, juntas"
            body="Readium reconoce las series de tus libros poco a poco, mientras usas la app con conexión. Si falta alguna, ponla desde la ficha del libro."
          />
        }
        renderItem={({ item }) => (
          <BookGroupRow
            name={item.name}
            detail={detail(item)}
            covers={item.books}
            icon="auto_stories"
            onPress={() => router.push({ pathname: '/series/[id]', params: { id: item.id } })}
          />
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({ flex: { flex: 1 } })
