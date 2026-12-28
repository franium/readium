import { useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { Button } from '@/ui/Button'
import { ConfirmDialog, DialogFrame, dialogActions, type Leave } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { PressableScale } from '@/ui/PressableScale'
import { Section, sectionAction } from '@/ui/Section'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, typescale, useTheme } from '@/ui/theme'
import { pickBytes } from '@/transfer/files'
import { isNotebookOf, kindleNotes, type KindleNotes } from '@/transfer/kindle-notes'
import { PdfError } from '@/transfer/pdf-text'
import { QUOTE_MAX_LENGTH, type Book, type Quote } from './book'
import { useLibrary } from './LibraryProvider'
import { QuoteShareSheet } from './QuoteShare'

/** With more than this the rest wait folded: a book read on a Kindle may bring dozens. */
const SHOWN = 3

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** The passages the reader copied; tap one to change it. */
export function QuotesSection({ book }: { book: Book }) {
  const theme = useTheme()
  const quotes = book.quotes ?? []
  const [editing, setEditing] = useState<Quote | 'new' | null>(null)
  const [sharing, setSharing] = useState<Quote | null>(null)
  const [all, setAll] = useState(false)
  const kindle = useKindleImport(book)
  return (
    <>
      <Section
        title="Citas"
        count={quotes.length > SHOWN ? quotes.length : undefined}
        trailing={<Button label="Nueva cita" variant="text" icon="add" onPress={() => setEditing('new')} style={sectionAction} />}
      >
        {quotes.length > 0 ? (
          <View style={styles.list}>
            {(all ? quotes : quotes.slice(0, SHOWN)).map((quote) => (
              <View key={quote.id} style={[styles.tile, { backgroundColor: theme.surfaceContainerLowest }]}>
                <PressableScale
                  accessibilityRole="button"
                  accessibilityHint="Abre la cita para cambiarla"
                  onPress={() => setEditing(quote)}
                  pressedScale={0.98}
                  rippleColor={theme.ripple}
                  style={styles.quote}
                >
                  <Text variant="bodyLarge">{quote.text}</Text>
                  {quote.page !== null ? (
                    <Text variant="figure" color={theme.onSurfaceVariant}>
                      Pág. {quote.page}
                    </Text>
                  ) : null}
                </PressableScale>
                <IconButton icon="share" accessibilityLabel="Compartir la cita" onPress={() => setSharing(quote)} />
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.actions}>
          {quotes.length > SHOWN ? <Button label={all ? 'Ver menos' : `Ver las ${quotes.length}`} variant="text" onPress={() => setAll(!all)} /> : null}
          <Button label="Importar de Kindle" variant="text" icon="import_export" accessibilityHint="Añade los subrayados del PDF que exporta Kindle" disabled={kindle.busy} onPress={kindle.pick} />
        </View>
      </Section>
      {kindle.doubtful ? (
        <ConfirmDialog
          title="¿Son de este libro?"
          supporting={`El PDF es de «${kindle.doubtful.title}», y sus citas irían a «${book.title}».`}
          confirmLabel="Añadir"
          onConfirm={kindle.accept}
          onDismiss={kindle.dismiss}
        />
      ) : null}
      {sharing ? <QuoteShareSheet book={book} quote={sharing} onClose={() => setSharing(null)} /> : null}
      {editing ? <QuoteSheet book={book} quote={editing === 'new' ? null : editing} onAdded={() => setAll(true)} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

/** Picks the PDF of a Kindle notebook and adds its highlights to the book; asks first when it seems to be of another one. */
function useKindleImport(book: Book) {
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const [busy, setBusy] = useState(false)
  const [doubtful, setDoubtful] = useState<KindleNotes | null>(null)

  const add = ({ quotes }: KindleNotes) => {
    const added = library.addQuotes(book.id, quotes)
    if (added.length === 0) return showSnackbar(quotes.length === 1 ? 'Ya tenías esa cita.' : `Ya tenías esas ${quotes.length} citas.`)
    haptic.confirm()
    showSnackbar(plural(added.length, 'cita añadida', 'citas añadidas'), {
      label: 'Deshacer',
      onPress: () => library.removeQuotes(book.id, added.map(({ id }) => id)),
    })
  }

  const pick = async () => {
    setBusy(true)
    try {
      const bytes = await pickBytes(['application/pdf'])
      if (!bytes) return
      const notes = kindleNotes(bytes)
      if (notes.quotes.length === 0) showSnackbar('Ese PDF no tiene subrayados de Kindle.')
      else if (isNotebookOf(notes, book)) add(notes)
      else setDoubtful(notes)
    } catch (error) {
      if (__DEV__) console.warn('Kindle import failed:', error)
      showSnackbar(error instanceof PdfError ? 'No se pudo leer ese PDF. Tiene que ser el que exporta Kindle.' : 'No se pudo abrir el archivo. Inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const dismiss = () => setDoubtful(null)
  const accept = () => {
    if (doubtful) add(doubtful)
    dismiss()
  }
  return { busy, doubtful, pick, accept, dismiss }
}

const KEYBOARD_DELAY_MS = 100

type QuoteSheetProps = { book: Book; quote: Quote | null; /** A new one goes at the end, which may be folded. */ onAdded: () => void; onClose: () => void }

function QuoteSheet({ book, quote, onAdded, onClose }: QuoteSheetProps) {
  const theme = useTheme()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const [text, setText] = useState(quote?.text ?? '')
  const [page, setPage] = useState(quote?.page ? String(quote.page) : '')
  const [missing, setMissing] = useState(false)

  const submit = (leave: Leave) => {
    if (text.trim() === '') return setMissing(true)
    leave(() => {
      library.saveQuote(book.id, { id: quote?.id ?? `q${Date.now()}`, text, page: Number(page) || null })
      haptic.confirm()
      if (!quote) onAdded()
      onClose()
    })
  }

  const remove = () => {
    if (!quote) return
    const place = (book.quotes ?? []).findIndex(({ id }) => id === quote.id)
    library.removeQuote(book.id, quote.id)
    onClose()
    showSnackbar('Cita eliminada', { label: 'Deshacer', onPress: () => library.saveQuote(book.id, quote, place) })
  }

  const field = { color: theme.onSurface, backgroundColor: theme.surface }
  return (
    <DialogFrame
      placement="sheet"
      onDismiss={onClose}
      // Android keeps the keyboard closed until the window has focus.
      onShow={() => {
        if (!quote) setTimeout(() => input.current?.focus(), KEYBOARD_DELAY_MS)
      }}
    >
      {(leave) => (
        <>
          <Text variant="headlineSmall" accessibilityRole="header">
            {quote ? 'Cambiar la cita' : 'Nueva cita'}
          </Text>
          <TextInput
            ref={input}
            value={text}
            onChangeText={(next) => {
              setText(next)
              setMissing(false)
            }}
            multiline
            maxLength={QUOTE_MAX_LENGTH}
            placeholder="Copia aquí el pasaje"
            placeholderTextColor={theme.onSurfaceVariant}
            accessibilityLabel="Texto de la cita"
            selectionColor={`${theme.primary}55`}
            cursorColor={theme.primary}
            textAlignVertical="top"
            style={[styles.input, styles.passage, typescale.bodyLarge, field, { borderColor: missing ? theme.error : theme.outlineVariant }]}
          />
          {missing ? (
            <Text variant="bodyMedium" color={theme.error} accessibilityLiveRegion="polite">
              Escribe la cita.
            </Text>
          ) : null}
          <TextInput
            value={page}
            onChangeText={(next) => setPage(next.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="Página (opcional)"
            placeholderTextColor={theme.onSurfaceVariant}
            accessibilityLabel="Página, opcional"
            selectionColor={`${theme.primary}55`}
            cursorColor={theme.primary}
            style={[styles.input, typescale.bodyLarge, field, { borderColor: theme.outlineVariant }]}
          />
          <View style={dialogActions}>
            {quote ? <Button label="Eliminar" variant="text" onPress={() => leave(remove)} style={styles.remove} /> : null}
            <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
            <Button label="Guardar" onPress={() => submit(leave)} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  tile: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: radius.md, overflow: 'hidden' },
  quote: { flex: 1, gap: spacing.xs, padding: spacing.lg, paddingRight: 0 },
  input: { minHeight: 56, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  // Grows with the passage, and scrolls before it pushes the buttons off the screen.
  passage: { minHeight: 120, maxHeight: 220 },
  remove: { marginRight: 'auto' },
})
