import { useEffect, useState, type ReactNode } from 'react'
import { Keyboard, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { Switch } from '@/ui/Switch'
import { Text } from '@/ui/Text'
import { radius, spacing, typescale, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { CARD_COLORS, CARD_NAME_MAX, CARD_SHAPES, cardNameProblem, KIND_NAME_MAX, kindNameProblem, kindOf, kindsFor, NO_CARDS, type Card, type CardKind, type CardShape } from './cards'
import { ShapeView } from './CardShape'
import { useBooks } from './LibraryProvider'

const SHAPE_LABEL: Record<CardShape, string> = { circle: 'Círculo', arch: 'Arco', cookie: 'Galleta', clover: 'Trébol' }

/** The title, the buttons and the padding of a sheet, and some air above it. */
const SHEET_FRAME = 220

/** The fields of a sheet: they scroll when the keyboard leaves them little room, and the buttons stay in sight. */
export function SheetFields({ children }: { children: ReactNode }) {
  const { height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [keyboard, setKeyboard] = useState(0)
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) => setKeyboard(event.endCoordinates.height))
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0))
    return () => {
      shown.remove()
      hidden.remove()
    }
  }, [])
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={{ maxHeight: Math.max(140, height - insets.top - keyboard - SHEET_FRAME) }}
      contentContainerStyle={styles.fields}
    >
      {children}
    </ScrollView>
  )
}

/** A name, a kind (or a new one) and, where the kind shows it, a colour. */
export function useCardDraft(book: Book, card?: Card) {
  const books = useBooks()
  const cards = book.cards ?? NO_CARDS
  const kinds = kindsFor(book, books)
  const [name, setName] = useState(card?.name ?? '')
  const [kindId, setKindId] = useState<string | null>(card ? kindOf(cards, card).id : (kinds[0]?.id ?? null))
  const [kindName, setKindName] = useState('')
  const [shape, setShape] = useState<CardShape>('clover')
  const [tiles, setTiles] = useState(false)
  const [color, setColor] = useState(() => {
    const free = CARD_COLORS.find(({ value }) => !cards.cards.some((c) => c.color === value))
    return card?.color ?? (free ?? CARD_COLORS[0])?.value
  })

  /** A null id is a kind being made. */
  const kind = kinds.find(({ id }) => id === kindId)
  const colored = kind ? kind.tiles === true : tiles

  return {
    name, setName, kinds, kindId, setKindId, kindName, setKindName, shape, setShape, tiles, setTiles, color, setColor, colored,
    problem: () => cardNameProblem(cards, name, card?.id) ?? (kind ? null : kindNameProblem(kinds, kindName)),
    result(): { card: Card; kind: CardKind } {
      const chosen: CardKind = kind ?? { id: `k${Date.now()}`, name: kindName.trim(), shape, ...(tiles && { tiles: true as const }) }
      return { card: { id: card?.id ?? `c${Date.now()}`, kind: chosen.id, name, ...(colored && color && { color }) }, kind: chosen }
    },
  }
}

export function CardFields({ draft }: { draft: ReturnType<typeof useCardDraft> }) {
  const theme = useTheme()
  const input = [styles.input, typescale.bodyLarge, { color: theme.onSurface, backgroundColor: theme.surface, borderColor: theme.outlineVariant }]
  const field = { placeholderTextColor: theme.onSurfaceVariant, selectionColor: `${theme.primary}55`, cursorColor: theme.primary, style: input } as const
  return (
    <>
      <TextInput {...field} value={draft.name} onChangeText={draft.setName} maxLength={CARD_NAME_MAX} autoCapitalize="words" placeholder="Nombre de la ficha" accessibilityLabel="Nombre de la ficha" />
      <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de ficha" style={styles.wrap}>
        {draft.kinds.map((kind) => (
          <FilterChip key={kind.id} label={kind.name} selected={kind.id === draft.kindId} onPress={() => draft.setKindId(kind.id)} />
        ))}
        <FilterChip label="Tipo nuevo" icon="add" selected={draft.kindId === null} onPress={() => draft.setKindId(null)} />
      </View>
      {draft.kindId === null ? (
        <>
          <TextInput {...field} value={draft.kindName} onChangeText={draft.setKindName} maxLength={KIND_NAME_MAX} autoCapitalize="sentences" placeholder="Nombre del tipo: Casas, Pistas…" accessibilityLabel="Nombre del tipo" />
          <View accessibilityRole="radiogroup" accessibilityLabel="Forma" style={styles.shapes}>
            {CARD_SHAPES.map((shape) => {
              const on = shape === draft.shape
              return (
                <PressableScale
                  key={shape}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={SHAPE_LABEL[shape]}
                  onPress={() => draft.setShape(shape)}
                  haptic
                  rippleColor={on ? theme.rippleOnColor : theme.ripple}
                  style={[styles.shape, { backgroundColor: on ? theme.primary : theme.surfaceContainerHighest, borderRadius: on ? radius.xl : radius.lg }]}
                >
                  <ShapeView shape={shape} size={32} color={on ? theme.onPrimary : theme.onSurface} />
                </PressableScale>
              )
            })}
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: draft.tiles }}
            accessibilityLabel="Un color para cada ficha"
            onPress={() => {
              haptic.tick()
              draft.setTiles(!draft.tiles)
            }}
            style={styles.option}
          >
            <View style={styles.flex}>
              <Text variant="bodyLarge">Un color para cada ficha</Text>
              <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
                Se ven como tarjetas grandes.
              </Text>
            </View>
            <Switch value={draft.tiles} />
          </Pressable>
        </>
      ) : null}
      {draft.colored ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Color" style={styles.wrap}>
          {CARD_COLORS.map(({ name, value }) => {
            const on = value === draft.color
            return (
              <PressableScale
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={name}
                onPress={() => draft.setColor(value)}
                haptic
                style={[styles.swatch, { backgroundColor: value, borderRadius: on ? radius.md : radius.full }]}
              >
                {on ? <Icon name="check" color="#FFFFFF" style={styles.check} /> : null}
              </PressableScale>
            )
          })}
        </View>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fields: { gap: spacing.md },
  input: { minHeight: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  // Chips are 32dp tall: the space between rows leaves each its 48dp target.
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
  shapes: { flexDirection: 'row', gap: spacing.sm },
  shape: { flex: 1, height: 64, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  option: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  swatch: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  check: { textShadowColor: 'rgba(0, 0, 0, 0.7)', textShadowRadius: 3 },
})
