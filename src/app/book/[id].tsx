import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { authorsLine, findDuplicate, MAIN_SHELVES, NOTES_MAX_LENGTH, plainDescription, SHELF_LABEL, type Book, type BookInfo, type Shelf } from '@/library/book'
import { BookClassification } from '@/library/BookClassification'
import { BookCollections } from '@/library/BookCollections'
import { BookHero, HERO_BAR, HERO_COVER_WIDTH } from '@/library/BookHero'
import { useBook, useBooks, useLibrary } from '@/library/LibraryProvider'
import { ReadingSection } from '@/library/ReadingSection'
import { ratingLine } from '@/search/community-rating'
import { searchClient } from '@/search/useBookSearch'
import { useCommunityRating } from '@/search/useCommunityRating'
import { needsDetails, useFillMissingDetails } from '@/transfer/fill-details'
import { ButtonGroup } from '@/ui/ButtonGroup'
import { EmptyState } from '@/ui/EmptyState'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { enterUp } from '@/ui/motion'
import { PressableScale } from '@/ui/PressableScale'
import { RatingStars } from '@/ui/RatingStars'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { MAX_BAR_TEXT_SCALE, radius, SCROLLED_UNDER, spacing, typescale, useTheme } from '@/ui/theme'

const RATING_LABEL = ['', 'No me gustó', 'Estuvo bien', 'Me gustó', 'Me encantó', 'Imprescindible'] as const

export default function BookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const library = useLibrary()
  const saved = useBook(id)
  const showSnackbar = useSnackbar()
  const info: BookInfo | undefined = saved ?? (id ? searchClient.remembered(id) : undefined)
  useFillMissingDetails(saved?.id, saved ? needsDetails(saved) : false)
  const community = useCommunityRating(info)
  const books = useBooks()
  // A search result or scan you already saved from another source opens your copy instead.
  const duplicate = !saved && info ? findDuplicate(books, info) : undefined
  const duplicateId = duplicate?.id
  const duplicateShelf = duplicate?.shelf
  useEffect(() => {
    if (!duplicateId || !duplicateShelf) return
    router.replace({ pathname: '/book/[id]', params: { id: duplicateId } })
    showSnackbar(`Ya lo tienes en ${SHELF_LABEL[duplicateShelf]}`)
  }, [duplicateId, duplicateShelf, router, showSnackbar])

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  // The bar turns solid as soon as the cover goes under it, and names the book once the title is gone.
  const titleGone = HERO_COVER_WIDTH * 1.5 + 56
  const barStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      scrollY.get(),
      [0, SCROLLED_UNDER * 2],
      [theme.surfaceContainer + '00', theme.surfaceContainer],
    ),
  }))
  const barTitle = useAnimatedStyle(() => {
    const p = interpolate(scrollY.get(), [titleGone - 8, titleGone + 16], [0, 1], Extrapolation.CLAMP)
    return { opacity: p, transform: [{ translateY: (1 - p) * 8 }] }
  })

  const topBar = (actions?: ReactNode, title?: string) => (
    <Animated.View style={[styles.topBar, { paddingTop: insets.top, height: insets.top + HERO_BAR }, barStyle]}>
      <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={goBack} color={theme.onSurface} />
      <Animated.View style={[styles.flex, barTitle]} importantForAccessibility="no-hide-descendants">
        {title ? (
          <Text variant="titleLarge" numberOfLines={1} maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}>
            {title}
          </Text>
        ) : null}
      </Animated.View>
      {actions}
    </Animated.View>
  )

  if (!info) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.surface, paddingTop: insets.top + HERO_BAR }]}>
        <EmptyState icon="menu_book" title="Libro no encontrado" body="Puede que lo hayas eliminado de tu biblioteca." />
        {topBar()}
      </View>
    )
  }

  const setShelf = (shelf: Shelf) => {
    if (saved) {
      const before = library.move(info.id, shelf)
      // One tap on the wrong segment must not cost the reading dates.
      if (before) showSnackbar(`Movido a ${SHELF_LABEL[shelf]}`, { label: 'Deshacer', onPress: () => library.restore(before) })
    } else {
      library.add(info, shelf)
      showSnackbar(`Añadido a ${SHELF_LABEL[shelf]}`)
    }
  }

  const setRating = (rating: number | null) => {
    // Rating a book you have not saved means you read it.
    if (!saved) library.add(info, 'read')
    library.rate(info.id, rating)
  }

  const remove = () => {
    const removed = library.remove(info.id)
    if (!removed) return
    goBack()
    showSnackbar('Libro eliminado', { label: 'Deshacer', onPress: () => library.restore(removed) })
  }

  const meta = [info.publishedYear, info.pageCount ? `${info.pageCount} páginas` : null].filter(Boolean).join(' · ')

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
      >
        <BookHero info={info} scrollY={scrollY} />
        <Animated.View entering={enterUp(120)} style={styles.heroText}>
          <Text variant="headlineSmall" emphasized accessibilityRole="header" style={styles.centerText}>
            {info.title}
          </Text>
          <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.centerText}>
            {authorsLine(info.authors)}
          </Text>
          {meta ? (
            <Text variant="labelLarge" color={theme.onSurfaceVariant}>
              {meta}
            </Text>
          ) : null}
          {community ? (
            <View
              accessible
              accessibilityLabel={`Valoración de otros lectores: ${ratingLine(community)}`}
              style={styles.community}
            >
              <Icon name="star" size={18} filled color={theme.primary} />
              <Text variant="labelLarge" color={theme.onSurfaceVariant}>
                {ratingLine(community)}
              </Text>
            </View>
          ) : null}
        </Animated.View>

        <Animated.View entering={enterUp(180)} style={styles.sections}>
          {/* The primary control stands alone under the hero; only grouped content gets a container. */}
          <View style={styles.shelf}>
            {saved ? null : (
              <Text variant="titleSmall" color={theme.onSurfaceVariant}>
                Guardar en
              </Text>
            )}
            <ButtonGroup
              accessibilityLabel="Estante"
              value={saved?.shelf ?? null}
              onChange={setShelf}
              options={MAIN_SHELVES.map((value) => ({ value, label: SHELF_LABEL[value], icon: 'check' as const }))}
            />
          </View>

          <Section title="Lectura">
            <ReadingSection info={info} saved={saved} />
          </Section>

          <View style={styles.rating}>
            <Text variant="titleSmall" color={theme.onSurfaceVariant}>
              Tu puntuación
            </Text>
            <RatingStars value={saved?.rating ?? null} onChange={setRating} size={36} />
            <Text variant="labelLarge" color={saved?.rating ? theme.primary : theme.onSurfaceVariant}>
              {saved?.rating ? RATING_LABEL[saved.rating] : 'Toca una estrella para puntuar'}
            </Text>
          </View>

          {saved ? (
            <Section title="Serie y temas">
              <BookClassification key={saved.id} book={saved} />
            </Section>
          ) : null}

          {saved ? (
            <Section title="Colecciones">
              <BookCollections bookId={saved.id} />
            </Section>
          ) : null}

          {saved ? (
            <Section title="Notas privadas">
              <Notes book={saved} />
            </Section>
          ) : null}

          {info.description ? (
            <View style={styles.synopsis}>
              <Text variant="titleMedium" accessibilityRole="header">
                Sinopsis
              </Text>
              <Description text={info.description} />
            </View>
          ) : null}
        </Animated.View>
      </Animated.ScrollView>
      {topBar(
        saved ? <IconButton icon="delete" accessibilityLabel="Eliminar de mi biblioteca" onPress={remove} color={theme.onSurface} /> : null,
        info.title,
      )}
    </View>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={[styles.section, { backgroundColor: theme.surfaceContainerLow }]}>
      <Text variant="titleSmall" color={theme.onSurfaceVariant}>
        {title}
      </Text>
      {children}
    </View>
  )
}

function Notes({ book }: { book: Book }) {
  const theme = useTheme()
  const library = useLibrary()
  const [text, setText] = useState(book.notes ?? '')
  const latest = useRef(text)
  const save = () => library.setNotes(book.id, latest.current)
  // Leaving the screen with the keyboard open does not always blur the field.
  useEffect(() => () => library.setNotes(book.id, latest.current), [library, book.id])
  return (
    <TextInput
      value={text}
      onChangeText={(next) => {
        latest.current = next
        setText(next)
      }}
      onBlur={save}
      multiline
      maxLength={NOTES_MAX_LENGTH}
      placeholder="Lo que quieras recordar: citas, ideas, tu reseña. Solo las ves tú."
      placeholderTextColor={theme.onSurfaceVariant}
      accessibilityLabel="Notas privadas"
      selectionColor={theme.primary}
      cursorColor={theme.primary}
      textAlignVertical="top"
      style={[styles.notes, typescale.bodyLarge, { color: theme.onSurface, backgroundColor: theme.surfaceContainer }]}
    />
  )
}

const COLLAPSED_LINES = 6

function Description({ text }: { text: string }) {
  const theme = useTheme()
  const [expanded, setExpanded] = useState(false)
  const plain = plainDescription(text)
  const long = plain.length > 320

  return (
    <View style={styles.description}>
      <Text variant="bodyLarge" numberOfLines={expanded || !long ? undefined : COLLAPSED_LINES}>
        {plain}
      </Text>
      {long ? (
        <PressableScale
          accessibilityRole="button"
          onPress={() => setExpanded((value) => !value)}
          style={styles.more}
          rippleColor={theme.ripple}
        >
          <Text variant="labelLarge" color={theme.primary}>
            {expanded ? 'Leer menos' : 'Leer más'}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  notes: { minHeight: 112, borderRadius: radius.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  heroText: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  centerText: { textAlign: 'center' },
  sections: { gap: spacing.lg, paddingHorizontal: spacing.lg, paddingTop: spacing.xl },
  shelf: { gap: spacing.sm },
  section: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md },
  rating: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm },
  synopsis: { gap: spacing.sm, paddingHorizontal: spacing.xs, paddingTop: spacing.sm },
  community: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  description: { gap: spacing.xs },
  more: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' },
})
