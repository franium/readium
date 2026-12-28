import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CardMapView } from '@/library/CardMapView'
import { NoteList, NoteText } from '@/library/CardNotes'
import { isDefaultKind, kindOf, kindsFor, NO_CARDS, notesOf, searchCards, type BookCards, type Card, type CardKind, type CardNote } from '@/library/cards'
import { CardNoteSheet, CardSheet, KindSheet } from '@/library/CardSheets'
import { CardFigure, KindFigure } from '@/library/CardShape'
import { useBook, useBooks } from '@/library/LibraryProvider'
import { Appear } from '@/ui/Appear'
import { Button } from '@/ui/Button'
import { ButtonGroup } from '@/ui/ButtonGroup'
import { EmptyState } from '@/ui/EmptyState'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { enterFromSide } from '@/ui/motion'
import { tileColor } from '@/ui/palette'
import { PressableScale } from '@/ui/PressableScale'
import { SearchBar } from '@/ui/SearchBar'
import { Section } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useSideSwipe } from '@/ui/useSideSwipe'

type CardsView = 'list' | 'map'

/** With more cards than this the list has a search. */
const SEARCH_FROM = 12

/** The cards of a book, as a list or as a map. */
export default function CardsScreen() {
  const { id, view: asked, card: start } = useLocalSearchParams<{ id: string; view?: string; card?: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const book = useBook(id)
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const [view, setView] = useState<CardsView>(asked === 'map' ? 'map' : 'list')
  /** The first one shows as the page opens: only a change slides in. */
  const [switched, setSwitched] = useState(false)
  const show = (next: CardsView) => {
    setSwitched(true)
    setView(next)
  }
  const swipeTo = (next: CardsView) => {
    haptic.tick()
    show(next)
  }
  const books = useBooks()
  /** The kind a card is being added to. */
  const [adding, setAdding] = useState<CardKind | null>(null)
  const [shaping, setShaping] = useState<CardKind | 'new' | null>(null)
  const [writing, setWriting] = useState<CardNote | 'new' | null>(null)
  const [query, setQuery] = useState('')
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/library'))
  const open = (card: string) => router.push({ pathname: '/card/[id]', params: { id, card } })

  const cards = book?.cards ?? NO_CARDS
  // Without cards there is no map to go to.
  const swipe = useSideSwipe((step) => {
    if (step === 1 && cards.cards.length > 0) swipeTo('map')
  })
  const loose = notesOf(cards, null)
  const searching = query.trim() !== ''
  const found = new Set(searchCards(cards.cards, query))
  // Those of the reader first. All are shown, empty or not: each is where its cards are added.
  const kinds = book ? kindsFor(book, books).sort((a, b) => Number(isDefaultKind(a.id)) - Number(isDefaultKind(b.id))) : []

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title="Fichas"
        subtitle={book?.title}
        onBack={goBack}
        scrollY={scrollY}
        trailing={book ? <IconButton icon="add" variant="filled" accessibilityLabel="Nueva nota" onPress={() => setWriting('new')} /> : undefined}
        below={
          cards.cards.length > 0 ? (
            <ButtonGroup
              accessibilityLabel="Vista"
              value={view}
              onChange={show}
              options={[{ value: 'list', label: 'Fichas' }, { value: 'map', label: 'Mapa' }]}
            />
          ) : undefined
        }
      />
      {!book ? (
        <View style={styles.flex}>
          <EmptyState icon="menu_book" title="Libro no encontrado" body="Puede que lo hayas eliminado de tu biblioteca." />
        </View>
      ) : view === 'map' && cards.cards.length > 0 ? (
        <Appear key="map" entering={switched ? enterFromSide('forward') : undefined} style={styles.flex}>
          <CardMapView book={book} start={start} onOpen={open} onBack={() => swipeTo('list')} />
        </Appear>
      ) : (
        <GestureDetector gesture={swipe}>
          <Appear key="list" entering={switched ? enterFromSide('back') : undefined} style={styles.flex}>
            <Animated.ScrollView
              onScroll={onScroll}
              scrollEventThrottle={16}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
            >
              {cards.cards.length === 0 ? (
                <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.intro}>
                  Una ficha por cada personaje, lugar, suceso o idea que quieras recordar. Si en sus notas escribes @ y el nombre de otra, quedan unidas en el mapa.
                </Text>
              ) : null}
              {cards.cards.length > SEARCH_FROM || searching ? <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar ficha" /> : null}
              {searching && found.size === 0 ? (
                <Text variant="bodyLarge" color={theme.onSurfaceVariant} accessibilityLiveRegion="polite" style={styles.intro}>
                  Ninguna ficha con ese nombre.
                </Text>
              ) : null}
              {kinds.map((kind) => {
                const inside = cards.cards.filter((card) => found.has(card) && kindOf(cards, card).id === kind.id)
                if (searching && inside.length === 0) return null
                return <KindGroup key={kind.id} kind={kind} inside={inside} cards={cards} onAdd={() => setAdding(kind)} onEdit={() => setShaping(kind)} onOpen={open} />
              })}
              {loose.length > 0 && !searching ? (
                <Section title="Notas sin ficha">
                  <NoteList notes={loose} cards={cards.cards} onOpen={setWriting} />
                </Section>
              ) : null}
              {searching ? null : <Button label="Nuevo tipo" variant="tonal" icon="add" onPress={() => setShaping('new')} style={styles.newKind} />}
            </Animated.ScrollView>
          </Appear>
        </GestureDetector>
      )}
      {book && adding ? <CardSheet book={book} kind={adding} onClose={() => setAdding(null)} /> : null}
      {book && shaping ? <KindSheet book={book} kind={shaping === 'new' ? undefined : shaping} onClose={() => setShaping(null)} /> : null}
      {book && writing ? <CardNoteSheet book={book} note={writing === 'new' ? undefined : writing} onClose={() => setWriting(null)} /> : null}
    </View>
  )
}

type KindGroupProps = { kind: CardKind; inside: Card[]; cards: BookCards; onAdd: () => void; onEdit: () => void; onOpen: (card: string) => void }

/** A kind with its cards; without any, one short row that waits for the first. */
function KindGroup({ kind, inside, cards, onAdd, onEdit, onOpen }: KindGroupProps) {
  const theme = useTheme()
  const actions = (
    <View style={styles.actions}>
      <IconButton icon="edit" accessibilityLabel={`Cambiar el tipo ${kind.name}`} onPress={onEdit} />
      <Button label="Añadir" variant="tonal" size="small" icon="add" accessibilityLabel={`Añadir una ficha a ${kind.name}`} onPress={onAdd} style={styles.add} />
    </View>
  )
  if (inside.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: theme.surfaceContainerLow }]}>
        <KindFigure kind={kind} size={36} />
        <Text variant="titleMedium" accessibilityRole="header" style={styles.flex}>
          {kind.name}
        </Text>
        {actions}
      </View>
    )
  }
  return (
    <Section title={kind.name} count={inside.length} trailing={actions}>
      <View style={kind.tiles ? styles.tiles : styles.rows}>
        {inside.map((card) =>
          kind.tiles ? (
            <CardTile key={card.id} card={card} kind={kind} cards={cards} onOpen={onOpen} />
          ) : (
            <CardRow key={card.id} card={card} kind={kind} cards={cards} onOpen={onOpen} />
          ),
        )}
      </View>
    </Section>
  )
}

type CardProps = { card: Card; kind: CardKind; cards: BookCards; onOpen: (card: string) => void }

/** Characters of the first note that a card shows: about two lines. */
const PREVIEW = 70

function CardRow({ card, kind, cards, onOpen }: CardProps) {
  const theme = useTheme()
  const first = notesOf(cards, card.id)[0]
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityHint="Abre la ficha"
      onPress={() => onOpen(card.id)}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={[styles.row, { backgroundColor: theme.surfaceContainerLowest }]}
    >
      <CardFigure card={card} kind={kind} size={44} />
      <View style={styles.flex}>
        <Text variant="titleMedium">{card.name}</Text>
        {first ? <NoteText text={first.text} cards={cards.cards} variant="bodyMedium" color={theme.onSurfaceVariant} limit={PREVIEW} /> : null}
      </View>
      <Icon name="chevron_right" />
    </PressableScale>
  )
}

function CardTile({ card, kind, cards, onOpen }: CardProps) {
  const theme = useTheme()
  const first = notesOf(cards, card.id)[0]
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityHint="Abre la ficha"
      onPress={() => onOpen(card.id)}
      rippleColor={theme.ripple}
      style={[styles.tile, { backgroundColor: card.color ? tileColor(card.color, theme) : theme.surfaceContainerLowest }]}
    >
      <CardFigure card={card} kind={kind} size={36} />
      <View>
        <Text variant="titleLarge" numberOfLines={2}>
          {card.name}
        </Text>
        {first ? (
          // On its own colour a chip would be one colour too many: a mention stays as the text.
          <Text variant="bodyMedium" numberOfLines={2}>
            {first.text}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing.md, paddingHorizontal: spacing.gutter, paddingTop: spacing.sm },
  intro: { paddingBottom: spacing.sm },
  actions: { flexDirection: 'row', alignItems: 'center' },
  add: { paddingHorizontal: spacing.md },
  // As tall as the header of a full one, so that a kind does not jump with its first card.
  empty: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, borderRadius: radius.card },
  newKind: { alignSelf: 'center', marginTop: spacing.xs },
  rows: { gap: spacing.sm },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderRadius: radius.lg, overflow: 'hidden' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Two to a row; an odd last one takes the whole row.
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 116, justifyContent: 'space-between', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, overflow: 'hidden' },
})
