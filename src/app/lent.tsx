import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { BookRow } from '@/library/BookRow'
import { useBooks, useLibrary } from '@/library/LibraryProvider'
import { isLongLoan, lentBooks, lentFor } from '@/library/loans'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { haptic } from '@/ui/haptics'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

/** The books the reader lent, and to whom. */
export default function LentScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const now = useNow()
  const lent = useMemo(() => lentBooks(books), [books])
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar prominent title="Prestados" onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} scrollY={scrollY} />
      <Animated.FlatList
        showsVerticalScrollIndicator={false}
        data={lent}
        keyExtractor={(book) => book.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.flex}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<EmptyState icon="book_2" title="No has prestado ningún libro" body="Cuando prestes uno, apúntalo en su ficha, en Tu ejemplar." />}
        renderItem={({ item }) => (
          <BookRow
            book={item}
            meta={
              item.lentTo ? (
                // A loan of months stands out: it may be time to ask for it back.
                <Text variant="labelLarge" color={isLongLoan(item.lentTo.at, now) ? theme.error : theme.primary} numberOfLines={2}>
                  {`${item.lentTo.name}, ${lentFor(item.lentTo.at, now)}${isLongLoan(item.lentTo.at, now) ? ' · ¿Te\u00a0lo\u00a0devolvió?' : ''}`}
                </Text>
              ) : null
            }
            trailing={
              <Button
                label="Devuelto"
                variant="text"
                size="small"
                onPress={() => {
                  const loan = item.lentTo
                  haptic.confirm()
                  library.setLoan(item.id, null)
                  showSnackbar(`${item.title}, de vuelta`, {
                    label: 'Deshacer',
                    onPress: () => (loan ? library.restore({ ...item, lentTo: loan }) : undefined),
                  })
                }}
              />
            }
          />
        )}
      />
      <PageNavigationBar active="profile" />
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingTop: spacing.sm, paddingBottom: spacing.xl },
})
