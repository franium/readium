import { useEffect, useState, type ComponentRef, type ReactNode, type Ref } from 'react'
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
import { CARD_COLORS, CARD_NAME_MAX, CARD_SHAPES, cardNameProblem, DEFAULT_KINDS, KIND_NAME_MAX, kindNameProblem, kindOf, kindsFor, NO_CARDS, type Card, type CardKind, type CardShape } from './cards'
import { ShapeView } from './CardShape'
import { useBooks } from './LibraryProvider'

const DEFAULT_KIND = DEFAULT_KINDS[0] as CardKind

const SHAPE_LABEL: Record<CardShape, string> = { circle: 'Círculo', arch: 'Arco', cookie: 'Galleta', clover: 'Trébol' }

/** The title, the buttons and the padding of a sheet, and some air above it. */
const SHEET_FRAME = 220

/** The fields of a sheet: they scroll when the keyboard leaves them little room, and the buttons stay in sight. */
export function SheetFields({ children, ref }: { children: ReactNode; ref?: Ref<ComponentRef<typeof ScrollView>> }) {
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
      ref={ref}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={{ maxHeight: Math.max(140, height - insets.top - keyboard - SHEET_FRAME) }}
      contentContainerStyle={styles.fields}
    >
      {children}
    </ScrollView>
  )
}

const newId = (letter: string) => `${letter}${Date.now()}`

/** The styles of a text field on a sheet. */
export function useSheetInput() {
  const theme = useTheme()
  return {
    placeholderTextColor: theme.onSurfaceVariant,
    selectionColor: `${theme.primary}55`,
    cursorColor: theme.primary,
    style: [styles.input, typescale.bodyLarge, { color: theme.onSurface, backgroundColor: theme.surface, borderColor: theme.outlineVariant }],
  }
}

/** A name, a kind and, where the kind shows it, a colour. */
export function useCardDraft(book: Book, card?: Card, startKind?: string) {
  const books = useBooks()
  const cards = book.cards ?? NO_CARDS
  const kinds = kindsFor(book, books)
  const [name, setName] = useState(card?.name ?? '')
  const [kindId, setKindId] = useState(card ? kindOf(cards, card).id : (startKind ?? DEFAULT_KIND.id))
  const [color, setColor] = useState(() => {
    const free = CARD_COLORS.find(({ value }) => !cards.cards.some((c) => c.color === value))
    return card?.color ?? (free ?? CARD_COLORS[0])?.value
  })
  const kind = kinds.find(({ id }) => id === kindId) ?? DEFAULT_KIND
  return {
    name, setName, kinds, kind, setKindId, color, setColor,
    problem: () => cardNameProblem(cards, name, card?.id),
    result: (): Card => ({ id: card?.id ?? newId('c'), kind: kind.id, name, ...(kind.tiles && color && { color }) }),
  }
}

type CardFieldsProps = {
  draft: ReturnType<typeof useCardDraft>
  /** Off when the kind is already known. */
  kinds?: boolean
  nameRef?: Ref<ComponentRef<typeof TextInput>>
}

export function CardFields({ draft, kinds = true, nameRef }: CardFieldsProps) {
  const field = useSheetInput()
  return (
    <>
      <TextInput {...field} ref={nameRef} value={draft.name} onChangeText={draft.setName} maxLength={CARD_NAME_MAX} autoCapitalize="words" placeholder="Nombre de la ficha" accessibilityLabel="Nombre de la ficha" />
      {kinds ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de ficha" style={styles.wrap}>
          {draft.kinds.map((kind) => (
            <FilterChip key={kind.id} label={kind.name} selected={kind.id === draft.kind.id} onPress={() => draft.setKindId(kind.id)} />
          ))}
        </View>
      ) : null}
      {draft.kind.tiles ? (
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

/** A name, a shape and whether its cards have colours. */
export function useKindDraft(kinds: readonly CardKind[], kind?: CardKind) {
  const [name, setName] = useState(kind?.name ?? '')
  const [shape, setShape] = useState<CardShape>(kind?.shape ?? 'clover')
  const [tiles, setTiles] = useState(kind?.tiles === true)
  return {
    name, setName, shape, setShape, tiles, setTiles,
    problem: () => kindNameProblem(kinds, name, kind?.id),
    result: (): CardKind => ({ id: kind?.id ?? newId('k'), name, shape, ...(tiles && { tiles: true as const }) }),
  }
}

export function KindFields({ draft, nameRef }: { draft: ReturnType<typeof useKindDraft>; nameRef?: Ref<ComponentRef<typeof TextInput>> }) {
  const theme = useTheme()
  const field = useSheetInput()
  return (
    <>
      <TextInput {...field} ref={nameRef} value={draft.name} onChangeText={draft.setName} maxLength={KIND_NAME_MAX} autoCapitalize="sentences" placeholder="Colores, Casas, Pistas…" accessibilityLabel="Nombre del tipo" />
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
