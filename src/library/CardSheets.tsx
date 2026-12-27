import { useRef, useState, type ComponentRef } from 'react'
import { ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions, type Leave } from '@/ui/Dialog'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { PressableScale } from '@/ui/PressableScale'
import { SearchBar } from '@/ui/SearchBar'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import type { Book } from './book'
import { CardFields, KindFields, SheetFields, useCardDraft, useKindDraft, useSheetInput } from './CardForm'
import { CARD_NOTE_MAX, completeMention, isDefaultKind, kindLabel, kindOf, kindsFor, kindUse, NO_CARDS, recentCards, removeCardNote, removeKind, saveCard, saveCardNote, saveKind, searchCards, typedMention, type BookCards, type Card, type CardKind, type CardNote, type FirstMention } from './cards'
import { CardFigure } from './CardShape'
import { useBooks, useLibrary } from './LibraryProvider'
import { radius, spacing, typescale, useTheme } from '@/ui/theme'

const KEYBOARD_DELAY_MS = 100
const SUGGESTIONS = 4
/** With more cards than this they are searched, not all laid out. */
const SEARCH_FROM = 8
/** Those shown before searching. */
const RECENT = 6

type NoteProps = {
  book: Book
  /** The note to change; without it, a new one. */
  note?: CardNote
  onClose: () => void
}

/** A loose note, and what it is about: a card, a new one, or none yet. */
export function CardNoteSheet({ book, note, onClose }: NoteProps) {
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const cards = book.cards ?? NO_CARDS
  const [text, setText] = useState(note?.text ?? '')
  const [about, setAbout] = useState<string | null>(note?.card ?? null)
  const [adding, setAdding] = useState(!note && cards.cards.length === 0)
  const [problem, setProblem] = useState<string | null>(null)
  const draft = useCardDraft(book)

  const many = cards.cards.length > SEARCH_FROM
  const [query, setQuery] = useState('')
  const searching = many && query.trim() !== ''
  const fields = useRef<ComponentRef<typeof ScrollView>>(null)
  /** Where the question starts among the fields. */
  const question = useRef(0)

  const typed = typedMention(text)
  const suggestions = typed === null ? [] : searchCards(cards.cards, typed).slice(0, SUGGESTIONS)
  const found = many ? searchCards(recentCards(cards), query).slice(0, RECENT) : cards.cards
  // The chosen one stays in sight, whatever is searched.
  const chosen = cards.cards.find(({ id }) => id === about)
  const options = chosen && !found.includes(chosen) ? [chosen, ...found] : found

  const submit = (leave: Leave) => {
    const empty = text.trim() === ''
    // A card can start without notes, just to have the name down.
    const wrong = empty && !adding ? 'Escribe la nota.' : adding ? draft.problem() : null
    if (wrong) return setProblem(wrong)
    leave(() => {
      library.editCards(book.id, (current) => {
        const made = adding ? draft.result() : null
        const next = made ? saveCard(current, made, draft.kind) : current
        if (empty) return next
        return saveCardNote(next, { id: note?.id ?? `n${Date.now()}`, text, page: note?.page ?? null, card: made?.id ?? about })
      })
      haptic.confirm()
      onClose()
    })
  }

  const remove = () => {
    if (!note) return
    const before = library.editCards(book.id, (current) => removeCardNote(current, note.id))
    onClose()
    showSnackbar('Nota eliminada', { label: 'Deshacer', onPress: () => library.editCards(book.id, () => before) })
  }

  const field = { color: theme.onSurface, backgroundColor: theme.surface, borderColor: theme.outlineVariant }
  const common = { placeholderTextColor: theme.onSurfaceVariant, selectionColor: `${theme.primary}55`, cursorColor: theme.primary } as const
  return (
    <DialogFrame
      placement="sheet"
      unsaved={text.trim() !== (note?.text ?? '') || (adding && draft.name.trim() !== '')}
      onDismiss={onClose}
      // Android keeps the keyboard closed until the window has focus.
      onShow={() => {
        if (!note) setTimeout(() => input.current?.focus(), KEYBOARD_DELAY_MS)
      }}
    >
      {(leave) => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            {note ? 'Cambiar la nota' : 'Nueva nota'}
          </Text>
          <SheetFields ref={fields}>
            <TextInput
              {...common}
              ref={input}
              value={text}
              onChangeText={(next) => {
                setText(next)
                setProblem(null)
              }}
              multiline
              maxLength={CARD_NOTE_MAX}
              placeholder={cards.cards.length > 0 ? 'Lo que quieras recordar. Con @ mencionas otra ficha' : 'Lo que quieras recordar'}
              accessibilityLabel="Nota"
              textAlignVertical="top"
              style={[styles.input, styles.note, typescale.bodyLarge, field]}
            />
            {suggestions.length > 0 ? (
              <View style={styles.chips}>
                {suggestions.map(({ id, name }) => (
                  <FilterChip key={id} role="button" label={`@${name}`} selected={false} onPress={() => setText(completeMention(text, name))} />
                ))}
              </View>
            ) : null}
            <Text variant="titleSmall" onLayout={(event) => (question.current = event.nativeEvent.layout.y)}>¿De quién o de qué es?</Text>
            {many ? (
              <SearchBar
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar ficha"
                color={theme.surface}
                // Up to the top of the sheet: what is found must not be under the keyboard.
                onFocus={() => setTimeout(() => fields.current?.scrollTo({ y: question.current }), KEYBOARD_DELAY_MS)}
              />
            ) : null}
            <View accessibilityRole="radiogroup" accessibilityLabel="Ficha de la nota" style={styles.chips}>
              {searching ? null : (
                <>
                  <FilterChip
                    label="Ficha nueva"
                    icon="add"
                    selected={adding}
                    onPress={() => {
                      setAdding(true)
                      setProblem(null)
                    }}
                  />
                  <FilterChip
                    label="Sin ficha"
                    selected={!adding && about === null}
                    onPress={() => {
                      setAdding(false)
                      setAbout(null)
                      setProblem(null)
                    }}
                  />
                </>
              )}
              {options.map(({ id, name }) => (
                <FilterChip
                  key={id}
                  label={name}
                  selected={!adding && about === id}
                  onPress={() => {
                    setAdding(false)
                    setAbout(id)
                    setProblem(null)
                  }}
                />
              ))}
            </View>
            {many && found.length === 0 ? <NoMatch /> : null}
            {adding ? <CardFields draft={draft} /> : null}
          </SheetFields>
          <Problem text={problem} />
          <Actions leave={leave} onRemove={note ? remove : undefined} onClose={onClose} onSubmit={submit} />
        </>
      )}
    </DialogFrame>
  )
}

type CardProps = {
  book: Book
  /** The card to change; without it, a new one of `kind`. */
  card?: Card
  kind?: CardKind
  onRemove?: () => void
  onClose: () => void
}

/** A card: its name, kind and colour. */
export function CardSheet({ book, card, kind, onRemove, onClose }: CardProps) {
  const library = useLibrary()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const draft = useCardDraft(book, card, kind?.id)
  const [problem, setProblem] = useState<string | null>(null)

  const submit = (leave: Leave) => {
    const wrong = draft.problem()
    if (wrong) return setProblem(wrong)
    leave(() => {
      library.editCards(book.id, (current) => saveCard(current, draft.result(), draft.kind))
      haptic.confirm()
      onClose()
    })
  }

  const remove = () => {
    onClose()
    onRemove?.()
  }

  return (
    <DialogFrame
      placement="sheet"
      unsaved={draft.name.trim() !== (card?.name ?? '')}
      onDismiss={onClose}
      onShow={() => {
        if (!card) setTimeout(() => input.current?.focus(), KEYBOARD_DELAY_MS)
      }}
    >
      {(leave) => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            {card ? 'Cambiar la ficha' : `Nueva ficha en ${draft.kind.name}`}
          </Text>
          <SheetFields>
            <CardFields draft={draft} kinds={card !== undefined} nameRef={input} />
          </SheetFields>
          <Problem text={problem} />
          <Actions leave={leave} onRemove={onRemove ? remove : undefined} onClose={onClose} onSubmit={submit} />
        </>
      )}
    </DialogFrame>
  )
}

/** A kind of card, on its own: made here, it waits for its first card. The books of a series share it. */
export function KindSheet({ book, kind, onClose }: { book: Book; kind?: CardKind; onClose: () => void }) {
  const library = useLibrary()
  const books = useBooks()
  const showSnackbar = useSnackbar()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const draft = useKindDraft(kindsFor(book, books), kind)
  const [problem, setProblem] = useState<string | null>(null)
  const use = kind ? kindUse(book, books, kind.id) : null

  const submit = (leave: Leave) => {
    const wrong = draft.problem()
    if (wrong) return setProblem(wrong)
    leave(() => {
      const next = draft.result()
      for (const { id } of use?.books ?? [book]) library.editCards(id, (current) => saveKind(current, next))
      haptic.confirm()
      onClose()
    })
  }

  const remove = () => {
    if (!kind || !use) return
    onClose()
    const before = use.books.map(({ id }) => ({ id, cards: library.editCards(id, (current) => removeKind(current, kind.id)) }))
    showSnackbar('Tipo eliminado', {
      label: 'Deshacer',
      onPress: () => {
        for (const { id, cards } of before) library.editCards(id, () => cards)
      },
    })
  }

  return (
    <DialogFrame
      placement="sheet"
      unsaved={draft.name.trim() !== (kind?.name ?? '')}
      onDismiss={onClose}
      onShow={() => {
        if (!kind) setTimeout(() => input.current?.focus(), KEYBOARD_DELAY_MS)
      }}
    >
      {(leave) => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            {kind ? 'Cambiar el tipo' : 'Nuevo tipo'}
          </Text>
          <SheetFields>
            <KindFields draft={draft} nameRef={input} />
          </SheetFields>
          <Problem text={problem} />
          {/* A kind with cards cannot go: they would be left without one. Nor can those every book has. */}
          <Actions leave={leave} onRemove={kind && use && !use.used && !isDefaultKind(kind.id) ? remove : undefined} onClose={onClose} onSubmit={submit} />
        </>
      )}
    </DialogFrame>
  )
}

function Actions({ leave, onRemove, onClose, onSubmit }: { leave: Leave; onRemove?: () => void; onClose: () => void; onSubmit: (leave: Leave) => void }) {
  return (
    <View style={dialogActions}>
      {onRemove ? <Button label="Eliminar" variant="text" onPress={() => leave(onRemove)} style={styles.remove} /> : null}
      <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
      <Button label="Guardar" onPress={() => onSubmit(leave)} />
    </View>
  )
}

/** Where the book first speaks of a card: a page or a chapter. */
export function FirstMentionSheet({ first, pages, onChange, onClose }: { first: FirstMention | null; pages: number | null; onChange: (first: FirstMention | null) => void; onClose: () => void }) {
  const field = useSheetInput()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const [unit, setUnit] = useState<FirstMention['unit']>(first?.unit ?? 'page')
  const [text, setText] = useState(first ? String(first.number) : '')
  const [problem, setProblem] = useState<string | null>(null)
  const label = unit === 'page' ? 'Página' : 'Capítulo'

  const submit = (leave: Leave) => {
    const number = Number(text)
    if (number < 1) return setProblem(unit === 'page' ? 'Escribe la página.' : 'Escribe el capítulo.')
    if (unit === 'page' && pages && number > pages) return setProblem(`El libro tiene ${pages} páginas.`)
    leave(() => {
      onChange({ unit, number })
      onClose()
    })
  }

  return (
    <DialogFrame placement="sheet" onDismiss={onClose} onShow={() => setTimeout(() => input.current?.focus(), KEYBOARD_DELAY_MS)}>
      {(leave) => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            Primera mención
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Página o capítulo" style={styles.chips}>
            <FilterChip label="Página" selected={unit === 'page'} onPress={() => setUnit('page')} />
            <FilterChip label="Capítulo" selected={unit === 'chapter'} onPress={() => setUnit('chapter')} />
          </View>
          <TextInput
            {...field}
            ref={input}
            value={text}
            onChangeText={(next) => {
              setText(next.replace(/[^\d]/g, ''))
              setProblem(null)
            }}
            keyboardType="number-pad"
            maxLength={6}
            placeholder={label}
            accessibilityLabel={label}
          />
          <Problem text={problem} />
          <View style={dialogActions}>
            {first ? (
              <Button
                label="Quitar"
                variant="text"
                onPress={() =>
                  leave(() => {
                    onChange(null)
                    onClose()
                  })
                }
                style={styles.remove}
              />
            ) : null}
            <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
            <Button label="Listo" onPress={() => submit(leave)} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

/** The cards one can still be joined to; picking one closes. */
export function ConnectSheet({ cards, options, onPick, onClose }: { cards: BookCards; options: readonly Card[]; onPick: (card: Card) => void; onClose: () => void }) {
  const theme = useTheme()
  const [query, setQuery] = useState('')
  const found = searchCards(options, query)
  return (
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {(leave) => (
        <>
          <View>
            <Text variant="headlineSmall" accessibilityRole="header">
              Conectar con…
            </Text>
            <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
              Su mención se añade a las notas.
            </Text>
          </View>
          {options.length > SEARCH_FROM ? <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar ficha" color={theme.surface} /> : null}
          <SheetFields>
            {found.length === 0 ? <NoMatch /> : null}
            <View>
              {found.map((card) => (
                <PressableScale
                  key={card.id}
                  accessibilityRole="button"
                  onPress={() =>
                    leave(() => {
                      onPick(card)
                      onClose()
                    })
                  }
                  haptic
                  pressedScale={0.98}
                  rippleColor={theme.ripple}
                  style={styles.option}
                >
                  <CardFigure card={card} kind={kindOf(cards, card)} size={40} />
                  <View style={styles.flex}>
                    <Text variant="titleMedium">{card.name}</Text>
                    <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
                      {kindLabel(kindOf(cards, card))}
                    </Text>
                  </View>
                </PressableScale>
              ))}
            </View>
          </SheetFields>
          <View style={dialogActions}>
            <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

function NoMatch() {
  const theme = useTheme()
  return (
    <Text variant="bodyMedium" color={theme.onSurfaceVariant} accessibilityLiveRegion="polite">
      Ninguna ficha con ese nombre.
    </Text>
  )
}

function Problem({ text }: { text: string | null }) {
  const theme = useTheme()
  if (!text) return null
  return (
    <Text variant="bodyMedium" color={theme.error} accessibilityLiveRegion="polite">
      {text}
    </Text>
  )
}

const styles = StyleSheet.create({
  input: { minHeight: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  note: { minHeight: 88, maxHeight: 160 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg, paddingVertical: spacing.sm },
  remove: { marginRight: 'auto' },
  flex: { flex: 1 },
  option: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, overflow: 'hidden' },
})
