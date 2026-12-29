import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { GridItem, gridRow, useGridColumns } from '@/library/BookGrid'
import { useBooks } from '@/library/LibraryProvider'
import { masterpieces } from '@/library/masterpieces'
import { EmptyState } from '@/ui/EmptyState'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** The few books the reader puts above their five stars. */
export default function MasterpiecesScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const best = useMemo(() => masterpieces(books), [books])
  const { columns, coverWidth } = useGridColumns()
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar prominent title="Obras maestras" onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} scrollY={scrollY} />
      <Animated.FlatList
        showsVerticalScrollIndicator={false}
        // A list cannot change its columns in place.
        key={columns}
        data={best}
        numColumns={columns}
        columnWrapperStyle={[gridRow, styles.row]}
        keyExtractor={(book) => book.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.flex}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<EmptyState icon="crown" title="Ninguna todavía" body="Cuando un libro con 5 estrellas se merezca algo más, márcalo en su página." />}
        renderItem={({ item }) => <GridItem book={item} width={coverWidth} byline />}
      />
      <PageNavigationBar active="index" />
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  row: { paddingHorizontal: spacing.gutter },
})
