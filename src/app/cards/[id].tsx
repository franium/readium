import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { CardMapView } from '@/library/CardMapView'
import { NoteList, NoteText } from '@/library/CardNotes'
import { isDefaultKind, kindOf, kindsFor, NO_CARDS, notesOf, type BookCards, type Card, type CardKind, type CardNote } from '@/library/cards'
import { CardNoteSheet, CardSheet, KindSheet } from '@/library/CardSheets'
import { CardFigure } from '@/library/CardShape'
import { useBook, useBooks } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { ButtonGroup } from '@/ui/ButtonGroup'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { tileColor } from '@/ui/palette'
import { PressableScale } from '@/ui/PressableScale'
import { Section, sectionAction } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

type CardsView = 'list' | 'map'

/** The cards of a book, as a list or as a map. */
export default function CardsScreen() {
  const { id, view: asked } = useLocalSearchParams<{ id: string; view?: string }>()
  const router = useRouter()
  const theme = useTheme()
  const book = useBook(id)
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const [view, setView] = useState<CardsView>(asked === 'map' ? 'map' : 'list')
  const books = useBooks()
  /** The kind a card is being added to. */
  const [adding, setAdding] = useState<CardKind | null>(null)
  const [shaping, setShaping] = useState<CardKind | 'new' | null>(null)
  const [writing, setWriting] = useState<CardNote | 'new' | null>(null)
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/library'))
  const open = (card: string) => router.push({ pathname: '/card/[id]', params: { id, card } })

  const cards = book?.cards ?? NO_CARDS
  const loose = notesOf(cards, null)
  // Those of the reader first. All are shown, empty or not: each is where its cards are added.
  const kinds = book ? kindsFor(book, books).sort((a, b) => Number(isDefaultKind(a.id)) - Number(isDefaultKind(b.id))) : []

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title={view === 'map' ? 'Mapa' : 'Fichas'}
        onBack={goBack}
        scrollY={scrollY}
        trailing={book ? <IconButton icon="add" variant="filled" accessibilityLabel="Nueva nota" onPress={() => setWriting('new')} /> : undefined}
        below={
          cards.cards.length > 0 ? (
            <ButtonGroup
              accessibilityLabel="Vista"
              value={view}
              onChange={setView}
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
        <CardMapView book={book} onOpen={open} />
      ) : (
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          {kinds.map((kind) => {
            const inside = cards.cards.filter((card) => kindOf(cards, card).id === kind.id)
            const actions = <KindActions kind={kind} onAdd={() => setAdding(kind)} onEdit={isDefaultKind(kind.id) ? undefined : () => setShaping(kind)} />
            return kind.tiles && inside.length > 0 ? (
              <Tiles key={kind.id} kind={kind} inside={inside} cards={cards} actions={actions} onOpen={open} />
            ) : (
              <Section key={kind.id} title={kind.name} trailing={actions}>
                {inside.length > 0 ? inside.map((card) => <CardRow key={card.id} card={card} kind={kind} cards={cards} onOpen={open} />) : null}
              </Section>
            )
          })}
          {loose.length > 0 ? (
            <Section title="Notas sin ficha">
              <NoteList notes={loose} cards={cards.cards} onOpen={setWriting} />
            </Section>
          ) : null}
          <Button label="Nuevo tipo" variant="outlined" icon="add" onPress={() => setShaping('new')} style={styles.newKind} />
        </Animated.ScrollView>
      )}
      {/* The map takes all the room there is. */}
      {view === 'map' && cards.cards.length > 0 ? null : <PageNavigationBar active="library" />}
      {book && adding ? <CardSheet book={book} kind={adding} onClose={() => setAdding(null)} /> : null}
      {book && shaping ? <KindSheet book={book} kind={shaping === 'new' ? undefined : shaping} onClose={() => setShaping(null)} /> : null}
      {book && writing ? <CardNoteSheet book={book} note={writing === 'new' ? undefined : writing} onClose={() => setWriting(null)} /> : null}
    </View>
  )
}

/** Beside the name of a kind: a new card of it and, for those of the reader, its settings. */
function KindActions({ kind, onAdd, onEdit }: { kind: CardKind; onAdd: () => void; onEdit?: () => void }) {
  return (
    <View style={[styles.actions, sectionAction]}>
      {onEdit ? <IconButton icon="edit" accessibilityLabel={`Cambiar el tipo ${kind.name}`} onPress={onEdit} /> : null}
      <Button label="Añadir" variant="text" icon="add" accessibilityLabel={`Añadir una ficha a ${kind.name}`} onPress={onAdd} />
    </View>
  )
}

type CardProps = { card: Card; kind: CardKind; cards: BookCards; onOpen: (card: string) => void }

function CardRow({ card, kind, cards, onOpen }: CardProps) {
  const theme = useTheme()
  const first = notesOf(cards, card.id)[0]
  return (
    <PressableScale accessibilityRole="button" accessibilityHint="Abre la ficha" onPress={() => onOpen(card.id)} pressedScale={0.98} rippleColor={theme.ripple} style={styles.row}>
      <CardFigure card={card} kind={kind} size={44} />
      <View style={styles.flex}>
        <Text variant="titleMedium">{card.name}</Text>
        {first ? <NoteText text={first.text} cards={cards.cards} variant="bodyMedium" color={theme.onSurfaceVariant} lines={2} /> : null}
      </View>
    </PressableScale>
  )
}

function Tiles({ kind, inside, cards, actions, onOpen }: { kind: CardKind; inside: Card[]; cards: BookCards; actions: ReactNode; onOpen: (card: string) => void }) {
  const theme = useTheme()
  return (
    <View style={styles.group}>
      <View style={styles.header}>
        <Text variant="titleMedium" accessibilityRole="header" style={styles.flex}>
          {kind.name}
        </Text>
        {actions}
      </View>
      <View style={styles.tiles}>
        {inside.map((card) => {
          const first = notesOf(cards, card.id)[0]
          return (
            <PressableScale
              key={card.id}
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
                  // On its own colour a mention would not always read: it stays as the text.
                  <Text variant="bodyMedium" numberOfLines={2}>
                    {first.text}
                  </Text>
                ) : null}
              </View>
            </PressableScale>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing.lg, paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  group: { gap: spacing.xs },
  // As in a Section, so that the names and the buttons line up.
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg },
  actions: { flexDirection: 'row', alignItems: 'center' },
  newKind: { alignSelf: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Two to a row; an odd last one takes the whole row.
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 116, justifyContent: 'space-between', gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, overflow: 'hidden' },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, overflow: 'hidden' },
})
