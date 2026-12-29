import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState, StyleSheet, TextInput, View } from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { authorsLine, findDuplicate, NOTES_MAX_LENGTH, plainDescription, SHELF_LABEL, type Book, type BookInfo, type Shelf } from '@/library/book'
import { CardsSection } from '@/library/BookCards'
import { BookHero, HERO_BAR, HERO_COVER_WIDTH } from '@/library/BookHero'
import { TopicPills } from '@/library/BookClassification'
import { FilingSection } from '@/library/BookFiling'
import { FinishedWhen } from '@/library/FinishedWhen'
import { QuotesSection } from '@/library/BookQuotes'
import { SessionsSection } from '@/library/BookSessions'
import { useBook, useBooks, useLibrary } from '@/library/LibraryProvider'
import { isMasterpiece, MASTERPIECE_RATING } from '@/library/masterpieces'
import { ReadingSection } from '@/library/ReadingSection'
import { useSharperCover } from '@/library/useSharperCover'
import { seriesId, titleInSeries, volumeLabel } from '@/library/series'
import { ratingLine, shortRating } from '@/search/community-rating'
import { searchClient } from '@/search/useBookSearch'
import { useCommunityRating } from '@/search/useCommunityRating'
import { useMissingCover } from '@/search/useMissingCover'
import { needsDetails, useFillMissingDetails } from '@/transfer/fill-details'
import { Appear } from '@/ui/Appear'
import { Button } from '@/ui/Button'
import { ButtonGroup } from '@/ui/ButtonGroup'
import { EmptyState } from '@/ui/EmptyState'
import { Icon, type IconName } from '@/ui/Icon'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { enterUp, popIn } from '@/ui/motion'
import { PressableScale } from '@/ui/PressableScale'
import { RatingInput } from '@/ui/RatingInput'
import { Section } from '@/ui/Section'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { MAX_BAR_TEXT_SCALE, radius, SCROLLED_UNDER, spacing, typescale, useTheme } from '@/ui/theme'

/** In the order a book goes through them. */
const SHELF_STEPS: readonly Shelf[] = ['want', 'reading', 'read']
const SHELF_ICON: Partial<Record<Shelf, IconName>> = { want: 'bookmark', reading: 'auto_stories', read: 'check_circle' }

export default function BookScreen() {
  const { id, note } = useLocalSearchParams<{ id: string; note?: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const library = useLibrary()
  const saved = useBook(id)
  const showSnackbar = useSnackbar()
  const result = useMissingCover(id && !saved ? searchClient.remembered(id) : undefined)
  const info: BookInfo | undefined = saved ?? result
  useFillMissingDetails(saved?.id, saved ? needsDetails(saved) : false)
  useSharperCover(saved?.id)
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

  const [askingWhen, setAskingWhen] = useState(false)

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  // The bar turns solid as soon as the cover goes under it, and names the book once the title is gone.
  const series = saved?.series
  const titleGone = HERO_COVER_WIDTH * 1.5 + 56 + (series ? PILL_ROOM : 0)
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
      <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={goBack} variant="surface" />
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
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        <View style={[styles.flex, { paddingTop: insets.top + HERO_BAR }]}>
          <EmptyState icon="menu_book" title="Libro no encontrado" body="Puede que lo hayas eliminado de tu biblioteca." />
        </View>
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

  const finishedIn = (year: number | null) => {
    haptic.confirm()
    setAskingWhen(false)
    if (!saved) library.add(info, 'read')
    const before = library.finishIn(info.id, year)
    showSnackbar(
      year === null ? 'En Leídos, sin fecha' : `En Leídos, terminado en ${year}`,
      saved && before ? { label: 'Deshacer', onPress: () => library.restore(before) } : undefined,
    )
  }

  const setRating = (rating: number | null) => {
    // Rating a book you have not saved means you read it.
    if (!saved) library.add(info, 'read')
    library.rate(info.id, rating)
    // A slip of the finger must not cost the mark.
    if (saved && isMasterpiece(saved) && rating !== MASTERPIECE_RATING) {
      showSnackbar('Ya no es una obra maestra', { label: 'Deshacer', onPress: () => library.restore(saved) })
    }
  }

  const remove = () => {
    const removed = library.remove(info.id)
    if (!removed) return
    goBack()
    showSnackbar('Libro eliminado', { label: 'Deshacer', onPress: () => library.restore(removed) })
  }

  const toggleWanted = () => {
    if (!saved) return
    const wanted = !saved.wanted
    library.setWanted(info.id, wanted)
    showSnackbar(wanted ? 'Añadido a tu lista de deseos' : 'Quitado de tu lista de deseos', {
      label: 'Deshacer',
      onPress: () => library.setWanted(info.id, !wanted),
    })
  }

  const title = titleInSeries(info.title, series)
  const meta = [info.publishedYear, info.pageCount ? `${info.pageCount} páginas` : null].filter(Boolean).join(' · ')

  const waiting = !saved || saved.shelf === 'want'
  const done = saved?.shelf === 'read'
  // Before starting a book, first what it is about; while reading it, what is written every day; once read, what the
  // reader made of it, and the dates further down. How it is filed is set once.
  // Each has its key, to move with the shelf without losing what is being written.
  // What the reader thinks of the book, together. What happens in it goes on the cards.
  const review = (
    <Section key="review" title="Tu puntuación" highlighted={done}>
      <View style={styles.rating}>
        <RatingInput
          value={saved?.rating ?? null}
          onChange={setRating}
          size={36}
          prominent={done}
          {...(done && { color: theme.onPrimaryContainer, hintColor: theme.onPrimaryContainer })}
        />
        {saved?.rating === MASTERPIECE_RATING ? (
          <Appear entering={popIn} style={styles.masterpiece}>
            <FilterChip role="checkbox" icon="crown" label="Obra maestra" selected={isMasterpiece(saved)} onPress={() => library.setMasterpiece(saved.id, !isMasterpiece(saved))} />
          </Appear>
        ) : null}
      </View>
      {saved ? (
        <View style={styles.review}>
          <Text variant="titleMedium" color={done ? theme.onPrimaryContainer : undefined} accessibilityRole="header">
            Tu reseña
          </Text>
          <Notes key={`notes-${saved.id}`} book={saved} />
        </View>
      ) : null}
    </Section>
  )
  // The widget asks for the page; the key lets it ask again on a book already open.
  const reading = (
    <ReadingSection
      key={`reading-${note ?? 'idle'}`}
      info={info}
      saved={saved}
      noting={note === '1'}
      onNoted={note ? () => router.setParams({ note: undefined }) : undefined}
    />
  )
  const cards = saved ? <CardsSection key="cards" book={saved} /> : null
  const quotes = saved ? <QuotesSection key="quotes" book={saved} /> : null
  const sessions = saved ? <SessionsSection key="sessions" book={saved} /> : null
  const filing = saved ? <FilingSection key={`filing-${saved.id}`} book={saved} /> : null
  const synopsis = info.description ? (
    <View key="synopsis" style={styles.synopsis}>
      <Text variant="titleMedium" accessibilityRole="header">
        Sinopsis
      </Text>
      <Description text={info.description} />
    </View>
  ) : null

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <Animated.ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
      >
        <BookHero info={info} masterpiece={saved ? isMasterpiece(saved) : false} scrollY={scrollY} />
        <Appear entering={enterUp(120)} style={styles.heroText}>
          {series ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityHint="Abre la serie, con los tomos que te faltan"
              onPress={() => router.push({ pathname: '/series/[id]', params: { id: seriesId(series.name) } })}
              pressedScale={0.96}
              rippleColor={theme.ripple}
              style={[styles.pill, { backgroundColor: theme.secondaryContainer }]}
            >
              <Text variant="labelLarge" color={theme.onSecondaryContainer} style={styles.centerText}>
                {[series.name, volumeLabel(series)].filter(Boolean).join(' · ')}
              </Text>
            </PressableScale>
          ) : null}
          <Text variant="headlineSmall" emphasized accessibilityRole="header" style={styles.centerText}>
            {title}
          </Text>
          <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.centerText}>
            {authorsLine(info.authors)}
          </Text>
          {meta || community ? (
            <View style={styles.meta}>
              {meta ? (
                <Text variant="labelLarge" color={theme.onSurfaceVariant}>
                  {community ? `${meta} ·` : meta}
                </Text>
              ) : null}
              {community ? (
                <View accessible accessibilityLabel={`Valoración de otros lectores: ${ratingLine(community)}`} style={styles.community}>
                  <Icon name="star" size={18} filled color={theme.primary} />
                  <Text variant="labelLarge" color={theme.onSurfaceVariant}>
                    {shortRating(community)}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
          {saved ? <TopicPills key={`topics-${saved.id}`} book={saved} /> : null}
        </Appear>

        <Appear entering={enterUp(180)} style={styles.sections}>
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
              options={SHELF_STEPS.map((value) => ({
                value,
                label: SHELF_LABEL[value],
                icon: SHELF_ICON[value],
                ...(value === 'read' && { more: { label: 'Elegir el año o dejarlo sin fecha', onPress: () => setAskingWhen(true) } }),
              }))}
            />
            {/* A book left unfinished may still carry the mark from Por leer: it can be taken off. */}
            {saved && (saved.shelf === 'want' || (saved.shelf === 'dropped' && saved.wanted)) ? (
              <View style={styles.wanted}>
                <FilterChip role="checkbox" icon="redeem" label="Lista de deseos" selected={saved.wanted === true} onPress={toggleWanted} />
              </View>
            ) : null}
          </View>

          {waiting
            ? [reading, cards, synopsis, filing, review, quotes, sessions]
            : done
              ? [review, cards, quotes, reading, sessions, filing, synopsis]
              : [reading, cards, review, quotes, sessions, filing, synopsis]}

          {/* Rarely needed, so it waits at the end instead of beside the title. */}
          {saved ? (
            <View style={styles.remove}>
              <Button label="Eliminar de mi biblioteca" variant="text" icon="delete" onPress={remove} />
            </View>
          ) : null}
        </Appear>
      </Animated.ScrollView>
      {topBar(
        saved ? (
          <IconButton
            icon="edit"
            accessibilityLabel="Editar los datos del libro"
            onPress={() => router.push({ pathname: '/edit-book', params: { id: saved.id } })}
            variant="surface"
          />
        ) : null,
        title,
      )}
      {askingWhen ? <FinishedWhen onChoose={finishedIn} onDismiss={() => setAskingWhen(false)} /> : null}
    </View>
  )
}

/** While writing, notes are saved after this pause: Android may close the app at any moment. */
const NOTES_PAUSE_MS = 800

const NOTES_PROMPT: Record<Shelf, string> = {
  want: 'Por qué quieres leerlo.',
  reading: 'Qué te está pareciendo.',
  read: 'Qué te ha parecido.',
  dropped: 'Por qué lo dejaste.',
}

function Notes({ book }: { book: Book }) {
  const theme = useTheme()
  const library = useLibrary()
  const [text, setText] = useState(book.notes ?? '')
  const latest = useRef(text)
  const save = () => library.setNotes(book.id, latest.current)
  // Leaving the screen with the keyboard open does not always blur the field.
  useEffect(() => () => library.setNotes(book.id, latest.current), [library, book.id])
  useEffect(() => {
    const timer = setTimeout(() => library.setNotes(book.id, latest.current), NOTES_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [library, book.id, text])
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') library.setNotes(book.id, latest.current)
    })
    return () => subscription.remove()
  }, [library, book.id])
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
      placeholder={`${NOTES_PROMPT[book.shelf]} Solo la\u00a0ves\u00a0tú.`}
      placeholderTextColor={theme.onSurfaceVariant}
      accessibilityLabel="Tu reseña"
      selectionColor={theme.primary}
      cursorColor={theme.primary}
      textAlignVertical="top"
      style={[styles.notes, typescale.bodyLarge, { color: theme.onSurface, backgroundColor: theme.surfaceContainerLowest }]}
    />
  )
}

/** What the series pill adds above the title on one line: itself and the gap. */
const PILL_ROOM = 32 + spacing.sm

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
  notes: { minHeight: 112, borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
  },
  heroText: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  pill: { minHeight: 32, justifyContent: 'center', borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, marginBottom: spacing.xs },
  centerText: { textAlign: 'center' },
  sections: { gap: spacing.lg, paddingHorizontal: spacing.gutter, paddingTop: spacing.xl },
  shelf: { gap: spacing.sm },
  // A 32dp chip in a 48dp target.
  wanted: { alignItems: 'center', paddingTop: spacing.sm },
  rating: { alignItems: 'center' },
  // A 32dp chip in a 48dp target.
  masterpiece: { paddingTop: spacing.md, paddingBottom: spacing.sm },
  review: { gap: spacing.sm, paddingTop: spacing.md },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: spacing.xs },
  synopsis: { gap: spacing.sm, paddingHorizontal: spacing.xs, paddingTop: spacing.sm },
  remove: { alignItems: 'center', paddingTop: spacing.lg },
  community: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  description: { gap: spacing.xs },
  more: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' },
})
