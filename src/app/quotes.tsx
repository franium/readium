import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useBooks } from '@/library/LibraryProvider'
import { libraryQuotes, type BookQuote } from '@/library/quotes'
import { QuoteShareSheet } from '@/library/QuoteShare'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { SearchBar } from '@/ui/SearchBar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** The quotes of every book, together. */
export default function QuotesScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const [query, setQuery] = useState('')
  const quotes = useMemo(() => libraryQuotes(books, query), [books, query])
  const searching = query.trim() !== ''
  const [sharing, setSharing] = useState<BookQuote | null>(null)

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title="Citas"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
        scrollY={scrollY}
        below={searching || quotes.length > 0 ? <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar en tus citas" /> : undefined}
      />
      <Animated.FlatList
        showsVerticalScrollIndicator={false}
        data={quotes}
        keyExtractor={(item) => item.key}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        ListEmptyComponent={
          searching ? (
            <EmptyState icon="search" title="Nada coincide" body={`Ninguna cita con “${query.trim()}”.`} />
          ) : (
            <EmptyState icon="edit_note" title="Aún no tienes citas" body="Guarda los pasajes que quieras recordar desde la ficha de cada libro, en Citas." />
          )
        }
        renderItem={({ item }) => <QuoteCard item={item} onShare={() => setSharing(item)} />}
      />
      {sharing ? <QuoteShareSheet book={sharing.book} quote={sharing.quote} onClose={() => setSharing(null)} /> : null}
      <PageNavigationBar active="profile" />
    </View>
  )
}

function QuoteCard({ item: { quote, book }, onShare }: { item: BookQuote; onShare: () => void }) {
  const router = useRouter()
  const theme = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: theme.surfaceContainerLow }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityHint="Abre el detalle del libro"
        onPress={() => router.push({ pathname: '/book/[id]', params: { id: book.id } })}
        pressedScale={0.98}
        rippleColor={theme.ripple}
        style={styles.passage}
      >
        <Text variant="titleLarge">{quote.text}</Text>
        <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
          {[book.title, book.authors[0], quote.page === null ? null : `pág.\u00a0${quote.page}`].filter(Boolean).join('\u00a0· ')}
        </Text>
      </PressableScale>
      <IconButton icon="share" accessibilityLabel="Compartir la cita" onPress={onShare} />
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.md },
  card: { flexDirection: 'row', alignItems: 'flex-end', paddingRight: spacing.xs, paddingBottom: spacing.xs, borderRadius: radius.card, overflow: 'hidden' },
  passage: { flex: 1, gap: spacing.md, padding: spacing.gutter, paddingRight: 0, paddingBottom: spacing.lg },
})
