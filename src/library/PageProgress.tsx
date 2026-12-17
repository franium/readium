import { useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions, type Leave } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { ProgressBar } from '@/ui/ProgressBar'
import { Slider } from '@/ui/Slider'
import { Text } from '@/ui/Text'
import { radius, spacing, tabular, typescale, useTheme } from '@/ui/theme'
import { readingProgress, type Book } from './book'
import { useLibrary, useSettings } from './LibraryProvider'
import { dayKey } from './month'

const percent = (page: number, pageCount: number) => Math.round((page / pageCount) * 100)

type BookProgressProps = {
  book: Book
  color: string
  trackColor: string
  /** "202 / 240 pág." instead of "Página 202 de 240". */
  compact?: boolean
}

/** The page a book is on, its share of the book and the bar; nothing when neither is known. */
export function BookProgress({ book, color, trackColor, compact = false }: BookProgressProps) {
  const page = book.currentPage ?? 0
  const spoken = book.pageCount ? `Página ${page} de ${book.pageCount}` : `Página ${page}`
  if (!book.pageCount && page === 0) return null
  const progress = book.pageCount ? (readingProgress(book) ?? 0) : null
  const share = progress === null ? null : `${Math.round(progress * 100)} %`
  return (
    <View style={styles.progress}>
      <View style={styles.page}>
        <Text variant="bodyMedium" color={color}>
          {compact && book.pageCount ? `${page} / ${book.pageCount} pág.` : spoken}
        </Text>
        {share ? (
          <Text variant="figure" color={color}>
            {share}
          </Text>
        ) : null}
      </View>
      {progress !== null ? <ProgressBar value={progress} label={`${spoken}, ${share}`} trackColor={trackColor} stop={false} /> : null}
    </View>
  )
}

/** A quick sheet for the page reached: typed, or dragged along the bar when the total is known. */
export function PageSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const theme = useTheme()
  const library = useLibrary()
  const settings = useSettings()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const [text, setText] = useState(book.currentPage === null ? '' : String(book.currentPage))
  const [missing, setMissing] = useState(false)
  const pageCount = book.pageCount || null
  const page = Number(text)
  const tooFar = pageCount !== null && page > pageCount
  const error = tooFar ? `El libro tiene ${pageCount} páginas.` : missing ? 'Escribe la página por la que vas.' : null

  const submit = (leave: Leave) => {
    if (text === '') return setMissing(true)
    if (tooFar) return
    leave(() => {
      library.setCurrentPage(book.id, page)
      // Going forward is reading; going back only corrects the page.
      if (page > (book.currentPage ?? 0)) settings.setDayRead(dayKey(Date.now()), true)
      haptic.confirm()
      onClose()
    })
  }

  return (
    // The keyboard waits for a tap on the number: the bar may be all that is needed.
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {(leave) => (
        <>
          <View>
            <Text variant="headlineSmall" accessibilityRole="header">
              ¿Por qué página vas?
            </Text>
            <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
              {book.title}
            </Text>
          </View>
          <View style={styles.entry}>
            <TextInput
              ref={input}
              value={text}
              onChangeText={(next) => {
                setText(next.replace(/[^\d]/g, ''))
                setMissing(false)
              }}
              keyboardType="number-pad"
              maxLength={6}
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={() => submit(leave)}
              accessibilityLabel="Página actual"
              // See-through: the selected text keeps its own colour on top.
              selectionColor={`${theme.primary}55`}
              cursorColor={theme.primary}
              style={[
                styles.input,
                typescale.headlineMedium,
                tabular,
                { color: theme.onSurface, backgroundColor: theme.surface, borderColor: error ? theme.error : theme.primary },
              ]}
            />
            {pageCount ? (
              <>
                <Text variant="figure" color={theme.onSurfaceVariant} style={styles.flex}>
                  de {pageCount}
                </Text>
                <Text variant="headlineMedium" emphasized color={theme.primary} numberOfLines={1} style={tabular}>
                  {Math.min(100, percent(page, pageCount))} %
                </Text>
              </>
            ) : null}
          </View>
          {pageCount ? (
            <Slider
              value={Math.min(page, pageCount)}
              max={pageCount}
              accessibilityLabel="Página actual"
              valueText={`Página ${page} de ${pageCount}`}
              trackColor={theme.surface}
              onChange={(next) => {
                setText(String(next))
                setMissing(false)
              }}
              // Selected, so that typing after a drag replaces the page instead of adding digits to it.
              onRelease={() => {
                if (input.current?.isFocused()) input.current.setSelection(0, 6)
              }}
            />
          ) : null}
          {error ? (
            <Text variant="bodyMedium" color={theme.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <View style={dialogActions}>
            <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
            <Button label="Guardar" onPress={() => submit(leave)} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  progress: { paddingTop: spacing.sm, gap: spacing.sm },
  // Wraps instead of squeezing with large text.
  page: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: spacing.sm },
  entry: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  input: { width: 120, minHeight: 60, borderWidth: 2, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 0 },
})
