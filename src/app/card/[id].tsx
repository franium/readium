import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { NoteText } from '@/library/CardNotes'
import {
  cardText, completeMention, connectionsOf, firstMentionText, kindLabel, kindOf, mentionParts, mentionsOf, NO_CARDS, notesOf,
  removeCard, saveCardText, searchCards, setFirstMention, textProblem, typedMention, type CardKind, type CardNote, type FirstMention,
} from '@/library/cards'
import { CardNoteSheet, CardSheet, ConnectSheet, FirstMentionSheet } from '@/library/CardSheets'
import { CardFigure } from '@/library/CardShape'
import { useBook, useLibrary } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/Dialog'
import { EmptyState } from '@/ui/EmptyState'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { MenuButton } from '@/ui/Menu'
import { PressableScale } from '@/ui/PressableScale'
import { Section } from '@/ui/Section'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, typescale, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

const SUGGESTIONS = 4

/** Why a card is joined to this one. */
const reason = (kind: CardKind, mentioned: boolean, name: string) =>
  `${kindLabel(kind)} · ${mentioned ? (['person', 'place', 'event'].includes(kind.id) ? 'Mencionado aquí' : 'Mención aquí') : `Menciona a ${name}`}`

type Action = { type: 'leave'; go: () => void } | { type: 'delete' }

/** One card of a book: its notes as one text, what they join it to, and where the book first speaks of it. */
export default function CardScreen() {
  const { id, card: cardId } = useLocalSearchParams<{ id: string; card: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const book = useBook(id)
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const saved = book?.cards ?? NO_CARDS
  const card = saved.cards.find((c) => c.id === cardId)

  /** The text being changed, and the notes it was made from. Null while it is as saved. */
  const [draft, setDraft] = useState<{ text: string; known: string[] } | null>(null)
  /** Undefined while it is as saved; null, to forget it. */
  const [first, setFirst] = useState<FirstMention | null | undefined>(undefined)
  const [writing, setWriting] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [sheet, setSheet] = useState<'card' | 'first' | 'connect' | null>(null)
  const [loose, setLoose] = useState<CardNote | null>(null)
  const [asking, setAsking] = useState<Action | null>(null)
  const [removing, setRemoving] = useState(false)
  const input = useRef<ComponentRef<typeof TextInput>>(null)

  const savedText = cardText(saved, cardId)
  const text = draft?.text ?? savedText
  const problem = textProblem(text)
  const changed = (draft !== null && draft.text.trim() !== savedText.trim()) || first !== undefined
  // The rest of the page follows what is written, before it is saved.
  const cards = draft && !problem ? saveCardText(saved, cardId, draft.text, draft.known) : saved

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/cards/[id]', params: { id } }))

  usePreventRemove(changed && !removing && card !== undefined, ({ repeat }) => setAsking({ type: 'leave', go: repeat }))

  // Once nothing holds the page back: it goes first, so that it is never seen without its card.
  useEffect(() => {
    if (!removing) return
    goBack()
    const before = library.editCards(id, (current) => removeCard(current, cardId))
    showSnackbar('Ficha y notas eliminadas', { label: 'Deshacer', onPress: () => library.editCards(id, () => before) })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it is asked for
  }, [removing])

  // Android can hide the keyboard and leave the field focused: the chips would not come back.
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', () => input.current?.blur())
    return () => hidden.remove()
  }, [])

  if (!book || !card) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        <TopBar prominent title="" onBack={goBack} scrollY={scrollY} />
        <View style={styles.flex}>{removing ? null : <EmptyState icon="edit_note" title="Esta ficha ya no existe" />}</View>
      </View>
    )
  }

  const kind = kindOf(cards, card)
  const connections = connectionsOf(cards, card.id)
  const free = cards.cards.filter((c) => c.id !== card.id && !connections.some((link) => link.card.id === c.id))
  const mentions = mentionParts(text, cards.cards).filter((part) => part.card && part.card.id !== card.id).length
  const looseMentions = mentionsOf(cards, card.id).filter((note) => note.card === null)
  const firstShown = first === undefined ? (card.first ?? null) : first
  const others = cards.cards.length > 1

  const typed = writing ? typedMention(text.slice(0, cursor)) : null
  const suggestions = typed === null ? [] : searchCards(cards.cards, typed).filter((c) => c.id !== card.id).slice(0, SUGGESTIONS)

  const change = (next: string) => setDraft((before) => ({ text: next, known: before?.known ?? notesOf(saved, card.id).map((note) => note.id) }))

  /** Writes at the cursor or, while not writing, at the end. */
  const insert = (added: (before: string) => string) => {
    const at = writing ? cursor : text.length
    const before = added(text.slice(0, at))
    change(before + text.slice(at))
    setCursor(before.length)
    if (writing) requestAnimationFrame(() => input.current?.setSelection(before.length, before.length))
    else setWriting(true)
  }
  const mention = () => insert((before) => `${before}${before === '' || /\s$/.test(before) ? '' : ' '}@`)

  const save = () => {
    if (problem) return
    library.editCards(id, (current) => {
      const next = draft ? saveCardText(current, card.id, draft.text, draft.known) : current
      return first === undefined ? next : setFirstMention(next, card.id, first)
    })
    setDraft(null)
    setFirst(undefined)
    Keyboard.dismiss()
    setWriting(false)
    haptic.confirm()
  }

  const open = (to: string) => router.push({ pathname: '/card/[id]', params: { id, card: to } })
  const openMap = () => router.push({ pathname: '/cards/[id]', params: { id, view: 'map', card: card.id } })

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title=""
        onBack={goBack}
        scrollY={scrollY}
        trailing={
          <View style={styles.actions}>
            <IconButton icon="hub" variant="soft" accessibilityLabel="Ver en el mapa" onPress={openMap} />
            {/* Deleting can be undone, so it asks only when there is something unsaved, which undoing does not bring back. */}
            <MenuButton
              icon="more_vert"
              label="Más opciones"
              options={[{ value: 'edit', label: 'Cambiar nombre y tipo' }, { value: 'delete', label: 'Eliminar la ficha' }]}
              onChoose={(value) => (value === 'edit' ? setSheet('card') : changed ? setAsking({ type: 'delete' }) : setRemoving(true))}
            />
          </View>
        }
      />
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.hero}>
            <CardFigure card={card} kind={kind} size={96} />
            <View style={styles.identity}>
              <View style={[styles.pill, { backgroundColor: theme.secondaryContainer }]}>
                <Text variant="labelMedium" color={theme.onSecondaryContainer}>
                  {kindLabel(kind)}
                </Text>
              </View>
              <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
                {book.title}
              </Text>
              <Text variant="headlineMedium" emphasized accessibilityRole="header">
                {card.name}
              </Text>
            </View>
          </View>

          <Section
            title="Notas"
            trailing={others ? <Button label="Mencionar" variant="tonal" size="small" icon="alternate_email" accessibilityHint="Enlaza con otra ficha desde las notas" onPress={mention} style={styles.small} /> : null}
          >
            <View style={styles.group}>
              {writing ? (
                <TextInput
                  ref={input}
                  value={text}
                  onChangeText={change}
                  onSelectionChange={(event) => setCursor(event.nativeEvent.selection.end)}
                  autoFocus
                  // After the field settles: it may start with the cursor at the beginning.
                  onFocus={() => requestAnimationFrame(() => input.current?.setSelection(cursor, cursor))}
                  onBlur={() => setWriting(false)}
                  multiline
                  scrollEnabled={false}
                  accessibilityLabel="Notas"
                  placeholder={PLACEHOLDER}
                  placeholderTextColor={theme.onSurfaceVariant}
                  selectionColor={`${theme.primary}55`}
                  cursorColor={theme.primary}
                  textAlignVertical="top"
                  style={[styles.field, typescale.bodyLarge, { color: theme.onSurface, backgroundColor: theme.surfaceContainerLowest }]}
                />
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={text === '' ? PLACEHOLDER : text}
                  accessibilityHint="Toca para escribir"
                  onPress={() => {
                    setCursor(text.length)
                    setWriting(true)
                  }}
                  style={[styles.field, { backgroundColor: theme.surfaceContainerLowest }]}
                >
                  {text === '' ? (
                    <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
                      {PLACEHOLDER}
                    </Text>
                  ) : (
                    <NoteText text={text} cards={cards.cards} onMention={(to) => (to.id === card.id ? undefined : open(to.id))} />
                  )}
                </Pressable>
              )}
              {suggestions.length > 0 ? (
                <View style={styles.chips}>
                  {suggestions.map(({ id: key, name }) => (
                    <FilterChip key={key} role="button" label={`@${name}`} selected={false} onPress={() => insert((before) => completeMention(before, name))} />
                  ))}
                </View>
              ) : null}
              {problem ? (
                <Text variant="bodySmall" color={theme.error} accessibilityLiveRegion="polite">
                  {problem}
                </Text>
              ) : (
                <View style={styles.foot}>
                  <Text variant="bodySmall" color={theme.onSurfaceVariant} style={styles.shrink}>
                    {others ? 'Escribe @ para enlazar con otra ficha' : 'Con más fichas podrás enlazarlas con @'}
                  </Text>
                  {others ? (
                    <Text variant="labelMedium" color={theme.onSurfaceVariant}>
                      {mentions === 1 ? '1 mención' : `${mentions} menciones`}
                    </Text>
                  ) : null}
                </View>
              )}
            </View>
          </Section>

          <Section
            title="Conexiones"
            count={connections.length || undefined}
            trailing={
              connections.length > 0 ? (
                <PressableScale accessibilityRole="button" accessibilityLabel="Ver en el mapa" onPress={openMap} haptic rippleColor={theme.ripple} style={styles.link}>
                  <Text variant="labelLarge" color={theme.primary}>
                    Ver en mapa
                  </Text>
                  <Icon name="arrow_forward" size={18} color={theme.primary} />
                </PressableScale>
              ) : null
            }
          >
            <View style={styles.group}>
              {connections.map(({ card: other, mentioned }) => (
                <PressableScale
                  key={other.id}
                  accessibilityRole="button"
                  accessibilityHint="Abre la ficha"
                  onPress={() => open(other.id)}
                  pressedScale={0.98}
                  rippleColor={theme.ripple}
                  style={[styles.row, { backgroundColor: theme.surfaceContainerLowest }]}
                >
                  <CardFigure card={other} kind={kindOf(cards, other)} size={44} />
                  <View style={styles.flex}>
                    <Text variant="titleMedium">{other.name}</Text>
                    <Text variant="bodySmall" color={theme.onSurfaceVariant}>
                      {reason(kindOf(cards, other), mentioned, card.name)}
                    </Text>
                  </View>
                  <Icon name="chevron_right" />
                </PressableScale>
              ))}
              {/* A note of no card joins nothing, but it speaks of this one. */}
              {looseMentions.map((note) => (
                <PressableScale
                  key={note.id}
                  accessibilityRole="button"
                  accessibilityHint="Abre la nota para cambiarla"
                  onPress={() => setLoose(note)}
                  pressedScale={0.98}
                  rippleColor={theme.ripple}
                  style={[styles.row, { backgroundColor: theme.surfaceContainerLowest }]}
                >
                  <View style={styles.looseIcon}>
                    <Icon name="edit_note" />
                  </View>
                  <View style={styles.flex}>
                    <Text variant="titleMedium">Nota sin ficha</Text>
                    <NoteText text={note.text} cards={cards.cards} variant="bodyMedium" color={theme.onSurfaceVariant} limit={70} />
                  </View>
                </PressableScale>
              ))}
              {free.length > 0 ? (
                <Button label="Conectar con otra ficha" variant="tonal" icon="add" onPress={() => setSheet('connect')} />
              ) : connections.length === 0 ? (
                <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
                  Aún no hay otras fichas con las que conectarla.
                </Text>
              ) : null}
            </View>
          </Section>

          <View style={[styles.reference, { backgroundColor: theme.surfaceContainerLow }]}>
            <Icon name="bookmark" color={theme.primary} />
            <View style={styles.flex}>
              <Text variant="titleMedium">Referencia en el libro</Text>
              <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
                {firstShown ? `Primera mención · ${firstMentionText(firstShown)}` : 'Primera mención sin apuntar'}
              </Text>
            </View>
            <Button
              label={firstShown ? 'Editar' : 'Añadir'}
              variant="tonal"
              size="small"
              accessibilityLabel={`${firstShown ? 'Editar' : 'Añadir'} la primera mención`}
              onPress={() => setSheet('first')}
              style={styles.small}
            />
          </View>
        </Animated.ScrollView>
        <View style={[styles.bar, { backgroundColor: theme.surface, borderTopColor: theme.outlineVariant, paddingBottom: insets.bottom + spacing.md }]}>
          <Button label="Guardar cambios" size="large" disabled={!changed || problem !== null} onPress={save} />
        </View>
      </KeyboardAvoidingView>

      {sheet === 'card' ? <CardSheet book={book} card={card} onClose={() => setSheet(null)} /> : null}
      {sheet === 'first' ? (
        <FirstMentionSheet
          first={firstShown}
          pages={book.pageCount}
          onChange={(next) => setFirst(next?.unit === card.first?.unit && next?.number === card.first?.number ? undefined : next)}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'connect' ? (
        <ConnectSheet cards={cards} options={free} onPick={({ name }) => change(text.trim() === '' ? `@${name}` : `${text.trimEnd()}\n@${name}`)} onClose={() => setSheet(null)} />
      ) : null}
      {loose ? <CardNoteSheet book={book} note={loose} onClose={() => setLoose(null)} /> : null}
      {asking ? (
        <ConfirmDialog
          title={asking.type === 'leave' ? '¿Salir sin guardar?' : `¿Eliminar a ${card.name}?`}
          supporting={asking.type === 'leave' ? 'Perderás los cambios de esta ficha.' : 'Se borran también sus notas, y perderás lo que no has guardado.'}
          confirmLabel={asking.type === 'leave' ? 'Salir' : 'Eliminar'}
          onConfirm={() => {
            setAsking(null)
            if (asking.type === 'delete') return setRemoving(true)
            setDraft(null)
            setFirst(undefined)
            asking.go()
          }}
          onDismiss={() => setAsking(null)}
        />
      ) : null}
    </View>
  )
}

const PLACEHOLDER = 'Quién es, qué ha hecho, qué quieres recordar'

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  content: { gap: spacing.md, paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingBottom: spacing.sm },
  identity: { flex: 1, alignItems: 'flex-start', gap: spacing.xs },
  pill: { minHeight: 24, justifyContent: 'center', borderRadius: radius.full, paddingHorizontal: spacing.md },
  small: { paddingHorizontal: spacing.md },
  group: { gap: spacing.sm },
  field: { minHeight: 128, borderRadius: radius.lg, padding: spacing.lg },
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.md },
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, marginRight: -spacing.sm, borderRadius: radius.full, overflow: 'hidden' },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, overflow: 'hidden' },
  looseIcon: { width: 44, alignItems: 'center' },
  reference: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.card },
  bar: { paddingHorizontal: spacing.gutter, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
})
