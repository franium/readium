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
  /** The kinds are being changed: each shows a pencil where it adds cards. */
  const [editing, setEditing] = useState(false)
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
  // Those of the reader first.
  const kinds = book ? kindsFor(book, books).sort((a, b) => Number(isDefaultKind(a.id)) - Number(isDefaultKind(b.id))) : []
  const groups = kinds.map((kind) => ({ kind, inside: cards.cards.filter((card) => found.has(card) && kindOf(cards, card).id === kind.id) }))
  const empty = searching ? [] : groups.flatMap(({ kind, inside }) => (inside.length === 0 ? [kind] : []))

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title="Fichas"
        subtitle={book?.title}
        onBack={goBack}
        scrollY={scrollY}
        trailing={book ? <IconButton icon="edit_note" variant="filled" accessibilityLabel="Nueva nota" onPress={() => setWriting('new')} /> : undefined}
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
              {groups.map(({ kind, inside }) =>
                inside.length === 0 ? null : (
                  <KindGroup key={kind.id} kind={kind} inside={inside} cards={cards} editing={editing} onAdd={() => setAdding(kind)} onEdit={() => setShaping(kind)} onOpen={open} />
                ),
              )}
              {loose.length > 0 && !searching ? (
                <Section title="Notas sin ficha">
                  <NoteList notes={loose} cards={cards.cards} onOpen={setWriting} />
                </Section>
              ) : null}
              {empty.length > 0 ? (
                <View style={styles.group}>
                  {cards.cards.length > 0 ? (
                    <Text variant="titleMedium" color={theme.onSurfaceVariant} accessibilityRole="header">
                      Sin fichas todavía
                    </Text>
                  ) : null}
                  <EmptyKinds kinds={empty} editing={editing} onPress={editing ? setShaping : setAdding} />
                </View>
              ) : null}
              {searching ? null : (
                <View style={styles.kindActions}>
                  <Button label="Nuevo tipo" variant="outlined" icon="add" onPress={() => setShaping('new')} />
                  <Button label={editing ? 'Listo' : 'Editar tipos'} variant={editing ? 'filled' : 'outlined'} icon={editing ? 'check' : 'edit'} onPress={() => setEditing(!editing)} />
                </View>
              )}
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

type KindGroupProps = { kind: CardKind; inside: Card[]; cards: BookCards; editing: boolean; onAdd: () => void; onEdit: () => void; onOpen: (card: string) => void }

/** A kind with its cards. */
function KindGroup({ kind, inside, cards, editing, onAdd, onEdit, onOpen }: KindGroupProps) {
  const theme = useTheme()
  return (
    <View style={styles.group}>
      <View style={styles.head}>
        <KindFigure kind={kind} size={36} />
        <View style={styles.title}>
          <Text variant="titleLarge" accessibilityRole="header" style={styles.shrink}>
            {kind.name}
          </Text>
          <Text variant="titleMedium" color={theme.onSurfaceVariant}>
            {inside.length}
          </Text>
        </View>
        {editing ? (
          <IconButton icon="edit" accessibilityLabel={`Cambiar el tipo ${kind.name}`} onPress={onEdit} />
        ) : (
          <IconButton icon="add" variant="tonal" accessibilityLabel={`Añadir una ficha a ${kind.name}`} onPress={onAdd} />
        )}
      </View>
      <View style={kind.tiles ? styles.tiles : styles.rows}>
        {inside.map((card) =>
          kind.tiles ? (
            <CardTile key={card.id} card={card} kind={kind} cards={cards} onOpen={onOpen} />
          ) : (
            <CardRow key={card.id} card={card} kind={kind} cards={cards} onOpen={onOpen} />
          ),
        )}
      </View>
    </View>
  )
}

type EmptyKindsProps = { kinds: CardKind[]; editing: boolean; onPress: (kind: CardKind) => void }

/** The kinds that wait for their first card, together and small. */
function EmptyKinds({ kinds, editing, onPress }: EmptyKindsProps) {
  const theme = useTheme()
  return (
    <View style={styles.empties}>
      {kinds.map((kind) => (
        <PressableScale
          key={kind.id}
          accessibilityRole="button"
          accessibilityLabel={editing ? `Cambiar el tipo ${kind.name}` : `Añadir una ficha a ${kind.name}`}
          onPress={() => onPress(kind)}
          haptic
          rippleColor={theme.ripple}
          style={[styles.empty, { backgroundColor: theme.surfaceContainerLow }]}
        >
          <KindFigure kind={kind} size={32} />
          <Text variant="labelLarge" style={styles.shrink}>
            {kind.name}
          </Text>
          <Icon name={editing ? 'edit' : 'add'} size={20} />
        </PressableScale>
      ))}
    </View>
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
      style={[styles.row, { backgroundColor: theme.surfaceContainerLow }]}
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
      style={[styles.tile, { backgroundColor: card.color ? tileColor(card.color, theme) : theme.surfaceContainerLow }]}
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
  shrink: { flexShrink: 1 },
  content: { gap: spacing.xl, paddingHorizontal: spacing.gutter, paddingTop: spacing.sm },
  intro: { paddingBottom: spacing.sm },
  group: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  empties: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  empty: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.sm, paddingRight: spacing.md, borderRadius: radius.full, overflow: 'hidden' },
  kindActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  // One list: its rows almost touch, and only its ends are fully round.
  rows: { gap: 3, borderRadius: radius.card, overflow: 'hidden' },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderRadius: radius.xs, overflow: 'hidden' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Two to a row; an odd last one takes the whole row.
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 116, justifyContent: 'space-between', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, overflow: 'hidden' },
})
