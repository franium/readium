import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { cardGroups, cardLinks, NO_CARDS } from './cards'
import { CardNoteSheet } from './CardSheets'
import { CardFigure, ShapeView } from './CardShape'

const SHOWN = 4
const FIGURE = 40

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** The way to the cards of a book and their map: how many there are, how they join, and a note in one tap. */
export function CardsSection({ book }: { book: Book }) {
  const router = useRouter()
  const theme = useTheme()
  const [writing, setWriting] = useState(false)
  const cards = book.cards ?? NO_CARDS
  const count = cards.cards.length
  const links = useMemo(() => cardLinks(cards).length, [cards])
  const shown = cardGroups(cards).flatMap(({ kind, cards: inside }) => inside.map((card) => ({ card, kind }))).slice(0, SHOWN)
  const summary =
    count > 0
      ? [plural(count, 'ficha', 'fichas'), links > 0 ? plural(links, 'conexión', 'conexiones') : null].filter(Boolean).join(' · ')
      : 'Quién es quién, lugares, sucesos e ideas'
  const open = (view?: 'map') => router.push({ pathname: '/cards/[id]', params: { id: book.id, ...(view && { view }) } })
  return (
    <View style={[styles.root, { backgroundColor: theme.surfaceContainerLow }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Fichas y mapa mental. ${summary}`}
        onPress={() => open()}
        pressedScale={0.98}
        rippleColor={theme.ripple}
        style={styles.link}
      >
        <View style={styles.badge}>
          <View style={StyleSheet.absoluteFill}>
            <ShapeView shape="cookie" size={BADGE} color={theme.primaryContainer} />
          </View>
          <Icon name="hub" color={theme.onPrimaryContainer} />
        </View>
        <View style={styles.flex}>
          <Text variant="titleMedium">Fichas y mapa mental</Text>
          <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
            {summary}
          </Text>
        </View>
        <Icon name="chevron_right" />
      </PressableScale>
      <View style={styles.row}>
        {count > 0 ? (
          <View importantForAccessibility="no-hide-descendants" style={styles.figures}>
            {shown.map(({ card, kind }) => (
              <CardFigure key={card.id} card={card} kind={kind} size={FIGURE} />
            ))}
          </View>
        ) : null}
        {count > 0 ? <Button label="Mapa" variant="tonal" onPress={() => open('map')} /> : null}
        {count > 0 ? (
          <IconButton icon="edit_note" variant="tonal" accessibilityLabel="Nueva nota" onPress={() => setWriting(true)} />
        ) : (
          <Button label="Nueva nota" variant="tonal" icon="edit_note" onPress={() => setWriting(true)} style={styles.flex} />
        )}
      </View>
      {writing ? <CardNoteSheet book={book} onClose={() => setWriting(false)} /> : null}
    </View>
  )
}

const BADGE = 48

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { borderRadius: radius.card, padding: spacing.sm, paddingBottom: spacing.lg, gap: spacing.xs },
  link: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.lg, overflow: 'hidden' },
  badge: { width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
  // Those that do not fit beside the buttons wrap to a second row, out of sight: none is cut in half.
  figures: { flex: 1, height: FIGURE, flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xs, overflow: 'hidden' },
})
