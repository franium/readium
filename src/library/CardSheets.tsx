import { useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions, type Leave } from '@/ui/Dialog'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { normalizeKey, type Book } from './book'
import { CardFields, SheetFields, useCardDraft } from './CardForm'
import { CARD_NOTE_MAX, completeMention, NO_CARDS, removeCard, removeCardNote, saveCard, saveCardNote, typedMention, type Card, type CardNote } from './cards'
import { useLibrary } from './LibraryProvider'
import { radius, spacing, typescale, useTheme } from '@/ui/theme'

const KEYBOARD_DELAY_MS = 100
const SUGGESTIONS = 4

type NoteProps = {
  book: Book
  /** The note to change; without it, a new one. */
  note?: CardNote
  /** The card a new note starts on. */
  card?: string
  onClose: () => void
}

/** A loose note, and what it is about: a card, a new one, or none yet. */
export function CardNoteSheet({ book, note, card, onClose }: NoteProps) {
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const cards = book.cards ?? NO_CARDS
  const [text, setText] = useState(note?.text ?? '')
  const [page, setPage] = useState(note?.page ? String(note.page) : '')
  const [about, setAbout] = useState<string | null>(note ? note.card : (card ?? null))
  const [adding, setAdding] = useState(!note && cards.cards.length === 0)
  const [problem, setProblem] = useState<string | null>(null)
  const draft = useCardDraft(book)

  const typed = typedMention(text)
  const suggestions = typed === null ? [] : cards.cards.filter(({ name }) => normalizeKey(name).startsWith(normalizeKey(typed))).slice(0, SUGGESTIONS)

  const submit = (leave: Leave) => {
    const empty = text.trim() === ''
    // A card can start without notes, just to have the name down.
    const wrong = empty && !adding ? 'Escribe la nota.' : adding ? draft.problem() : null
    if (wrong) return setProblem(wrong)
    leave(() => {
      library.editCards(book.id, (current) => {
        const made = adding ? draft.result() : null
        const next = made ? saveCard(current, made.card, made.kind) : current
        if (empty) return next
        return saveCardNote(next, { id: note?.id ?? `n${Date.now()}`, text, page: Number(page) || null, card: made?.card.id ?? about })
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
      onDismiss={onClose}
      // Android keeps the keyboard closed until the window has focus.
      onShow={() => {
        if (!note) setTimeout(() => input.current?.focus(), KEYBOARD_DELAY_MS)
      }}
    >
      {(leave) => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            {note ? 'Cambiar la nota' : 'Nota rápida'}
          </Text>
          <SheetFields>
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
            <Text variant="titleSmall">¿De quién o de qué es?</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Ficha de la nota" style={styles.chips}>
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
              {cards.cards.map(({ id, name }) => (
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
            {adding ? <CardFields draft={draft} /> : null}
            <TextInput
              {...common}
              value={page}
              onChangeText={(next) => setPage(next.replace(/[^\d]/g, ''))}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Página (opcional)"
              accessibilityLabel="Página, opcional"
              style={[styles.input, typescale.bodyLarge, field]}
            />
          </SheetFields>
          <Problem text={problem} />
          <View style={dialogActions}>
            {note ? <Button label="Eliminar" variant="text" onPress={() => leave(remove)} style={styles.remove} /> : null}
            <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
            <Button label="Guardar" onPress={() => submit(leave)} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

/** Changes a card: its name, kind and colour. */
export function CardSheet({ book, card, onRemove, onClose }: { book: Book; card: Card; onRemove: () => void; onClose: () => void }) {
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const draft = useCardDraft(book, card)
  const [problem, setProblem] = useState<string | null>(null)

  const submit = (leave: Leave) => {
    const wrong = draft.problem()
    if (wrong) return setProblem(wrong)
    leave(() => {
      const { card: next, kind } = draft.result()
      library.editCards(book.id, (current) => saveCard(current, next, kind))
      haptic.confirm()
      onClose()
    })
  }

  const remove = () => {
    onClose()
    onRemove()
    const before = library.editCards(book.id, (current) => removeCard(current, card.id))
    showSnackbar('Ficha y notas eliminadas', { label: 'Deshacer', onPress: () => library.editCards(book.id, () => before) })
  }

  return (
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {(leave) => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            Cambiar la ficha
          </Text>
          <SheetFields>
            <CardFields draft={draft} />
          </SheetFields>
          <Problem text={problem} />
          <View style={dialogActions}>
            <Button label="Eliminar" variant="text" onPress={() => leave(remove)} style={styles.remove} />
            <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
            <Button label="Guardar" onPress={() => submit(leave)} />
          </View>
        </>
      )}
    </DialogFrame>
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
})
