import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { PressableScale } from '@/ui/PressableScale'
import { Section, sectionAction } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { cardGroups, NO_CARDS } from './cards'
import { CardNoteSheet } from './CardSheets'
import { CardFigure } from './CardShape'

const SHOWN = 5

/** Who and what the reader noted down of a book: a look at the cards, and the way to them. */
export function CardsSection({ book }: { book: Book }) {
  const router = useRouter()
  const theme = useTheme()
  const [writing, setWriting] = useState(false)
  const cards = book.cards ?? NO_CARDS
  const shown = cardGroups(cards).flatMap(({ kind, cards: inside }) => inside.map((card) => ({ card, kind }))).slice(0, SHOWN)
  const count = cards.cards.length
  const open = (view?: 'map') => router.push({ pathname: '/cards/[id]', params: { id: book.id, ...(view && { view }) } })
  return (
    <>
      <Section title="Fichas" trailing={<Button label="Nueva nota" variant="text" icon="add" onPress={() => setWriting(true)} style={sectionAction} />}>
        {count > 0 || cards.notes.length > 0 ? (
          <View style={styles.content}>
            {count > 0 ? (
              <View style={styles.row}>
                {shown.map(({ card, kind }) => (
                  <PressableScale
                    key={card.id}
                    accessibilityRole="button"
                    accessibilityLabel={card.name}
                    accessibilityHint="Abre la ficha"
                    onPress={() => router.push({ pathname: '/card/[id]', params: { id: book.id, card: card.id } })}
                    rippleColor={theme.ripple}
                    style={styles.card}
                  >
                    <CardFigure card={card} kind={kind} size={48} />
                    <Text variant="labelMedium" numberOfLines={1}>
                      {card.name}
                    </Text>
                  </PressableScale>
                ))}
              </View>
            ) : null}
            <View style={styles.buttons}>
              <Button label={count > SHOWN ? `Ver las ${count}` : 'Ver todo'} variant="tonal" onPress={() => open()} style={styles.button} />
              {count > 0 ? <Button label="Mapa" variant="tonal" onPress={() => open('map')} style={styles.button} /> : null}
            </View>
          </View>
        ) : null}
      </Section>
      {writing ? <CardNoteSheet book={book} onClose={() => setWriting(false)} /> : null}
    </>
  )
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg },
  row: { flexDirection: 'row' },
  card: { width: `${100 / SHOWN}%`, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs, borderRadius: radius.md, overflow: 'hidden' },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  button: { flex: 1 },
})
