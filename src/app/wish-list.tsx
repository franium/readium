import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { GridItem, gridRow, useGridColumns } from '@/library/BookGrid'
import { useBooks } from '@/library/LibraryProvider'
import { wishList } from '@/library/wish-list'
import { WishListShareSheet } from '@/library/WishListShare'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** The books the reader wants and has no copy of yet, to look at or to share with whoever asks what to give. */
export default function WishListScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const wished = useMemo(() => wishList(books), [books])
  const [sharing, setSharing] = useState(false)
  const { columns, coverWidth } = useGridColumns()
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title="Lista de deseos"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
        scrollY={scrollY}
        trailing={wished.length > 0 ? <IconButton icon="share" variant="soft" accessibilityLabel="Compartir la lista de deseos" onPress={() => setSharing(true)} /> : undefined}
      />
      <Animated.FlatList
        showsVerticalScrollIndicator={false}
        // A list cannot change its columns in place.
        key={columns}
        data={wished}
        numColumns={columns}
        columnWrapperStyle={[gridRow, styles.row]}
        keyExtractor={(book) => book.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.flex}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<EmptyState icon="redeem" title="Tu lista está vacía" body="En la página de un libro de Por leer, toca «Lista de deseos» si aún no lo tienes." />}
        renderItem={({ item }) => <GridItem book={item} width={coverWidth} byline />}
      />
      <PageNavigationBar active="index" />
      {sharing ? <WishListShareSheet books={books} onClose={() => setSharing(false)} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  row: { paddingHorizontal: spacing.gutter },
})
