import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { NoteList, NoteText } from '@/library/CardNotes'
import { kindOf, mentionsOf, NO_CARDS, notesOf, type CardNote } from '@/library/cards'
import { CardNoteSheet, CardSheet } from '@/library/CardSheets'
import { CardFigure } from '@/library/CardShape'
import { useBook } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { Section, sectionAction } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** One card of a book: its notes, and those of others that mention it. */
export default function CardScreen() {
  const { id, card: cardId } = useLocalSearchParams<{ id: string; card: string }>()
  const router = useRouter()
  const theme = useTheme()
  const book = useBook(id)
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const [editing, setEditing] = useState(false)
  const [writing, setWriting] = useState<CardNote | 'new' | null>(null)
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/cards/[id]', params: { id } }))

  const cards = book?.cards ?? NO_CARDS
  const card = cards.cards.find((c) => c.id === cardId)
  if (!book || !card) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        <TopBar title="" onBack={goBack} scrollY={scrollY} />
        <View style={styles.flex}>
          <EmptyState icon="edit_note" title="Esta ficha ya no existe" />
        </View>
        <PageNavigationBar active="library" />
      </View>
    )
  }

  const kind = kindOf(cards, card)
  const notes = notesOf(cards, card.id)
  const mentions = mentionsOf(cards, card.id)
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar title="" onBack={goBack} scrollY={scrollY} trailing={<IconButton icon="edit" accessibilityLabel="Cambiar la ficha" onPress={() => setEditing(true)} />} />
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <CardFigure card={card} kind={kind} size={128} />
          <View style={[styles.pill, { backgroundColor: theme.secondaryContainer }]}>
            <Text variant="labelLarge" color={theme.onSecondaryContainer}>
              {kind.name}
            </Text>
          </View>
          <Text variant="headlineMedium" emphasized accessibilityRole="header" style={styles.center}>
            {card.name}
          </Text>
          <Text variant="bodyMedium" color={theme.onSurfaceVariant} style={styles.center}>
            {book.title}
          </Text>
        </View>
        <Section title="Notas" trailing={<Button label="Nueva nota" variant="text" icon="add" onPress={() => setWriting('new')} style={sectionAction} />}>
          {notes.length > 0 ? <NoteList notes={notes} cards={cards.cards} onOpen={setWriting} /> : null}
        </Section>
        {mentions.length > 0 ? (
          <Section title="Dónde se menciona">
            {mentions.map((note) => {
              const from = cards.cards.find((c) => c.id === note.card)
              return (
                <PressableScale
                  key={note.id}
                  accessibilityRole="button"
                  accessibilityHint={from ? 'Abre la ficha' : 'Abre la nota para cambiarla'}
                  onPress={() => (from ? router.push({ pathname: '/card/[id]', params: { id, card: from.id } }) : setWriting(note))}
                  pressedScale={0.98}
                  rippleColor={theme.ripple}
                  style={styles.row}
                >
                  {from ? <CardFigure card={from} kind={kindOf(cards, from)} size={44} /> : null}
                  <View style={styles.flex}>
                    <Text variant="titleMedium">{from?.name ?? 'Nota sin ficha'}</Text>
                    <NoteText text={note.text} cards={cards.cards} variant="bodyMedium" color={theme.onSurfaceVariant} />
                  </View>
                </PressableScale>
              )
            })}
          </Section>
        ) : null}
      </Animated.ScrollView>
      <PageNavigationBar active="library" />
      {editing ? <CardSheet book={book} card={card} onRemove={goBack} onClose={() => setEditing(false)} /> : null}
      {writing ? <CardNoteSheet book={book} note={writing === 'new' ? undefined : writing} card={card.id} onClose={() => setWriting(null)} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing.lg, paddingHorizontal: spacing.gutter, paddingBottom: spacing.xl },
  hero: { alignItems: 'center', gap: spacing.xs, paddingBottom: spacing.sm },
  pill: { minHeight: 32, justifyContent: 'center', borderRadius: radius.lg, paddingHorizontal: spacing.md, marginTop: spacing.md },
  center: { textAlign: 'center' },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, overflow: 'hidden' },
})
