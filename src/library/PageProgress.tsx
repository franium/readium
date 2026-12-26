import { useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { Button } from '@/ui/Button'
import { DialogFrame, dialogActions, type Leave } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { ProgressBar } from '@/ui/ProgressBar'
import { Slider } from '@/ui/Slider'
import { Text } from '@/ui/Text'
import { radius, spacing, tabular, typescale, useTheme } from '@/ui/theme'
import { DURATION_MAX, formatDuration, pageAtPercent, progressLine, progressUnit, readingProgress, SESSION_MAX_MINUTES, type Book } from './book'
import { useLibrary, useSettings } from './LibraryProvider'
import { dayKey } from './month'
import { FORGOTTEN_MINUTES, minutesOf, SESSION_KEY, type ActiveSession } from './session'

const percent = (page: number, pageCount: number) => Math.round((page / pageCount) * 100)

type BookProgressProps = {
  book: Book
  color: string
  trackColor: string
  /** "202 / 240 pág." instead of "Página 202 de 240". */
  compact?: boolean
}

/** How far along the book is, from 0 to 1; null when its length is not known. */
const shareOf = (book: Book) => readingProgress(book) ?? (book.pageCount || (progressUnit(book) === 'time' && book.duration) ? 0 : null)
const shareText = (share: number) => `${Math.round(share * 100)} %`

/** The share of the book already read, in a sand pill; nothing when its length is not known. */
export function SharePill({ book }: { book: Book }) {
  const theme = useTheme()
  const share = shareOf(book)
  if (share === null) return null
  return (
    <View style={[styles.pill, { backgroundColor: theme.secondaryContainer }]}>
      <Text variant="figure" color={theme.onSecondaryContainer}>
        {shareText(share)}
      </Text>
    </View>
  )
}

/** The thick bar of the leading card and the page under it, for where `SharePill` already tells the share. */
export function LeadingProgress({ book, color, trackColor }: Omit<BookProgressProps, 'compact'>) {
  const line = progressLine(book)
  const share = shareOf(book)
  if (line === null) return null
  return (
    <View style={styles.leading}>
      {share !== null ? <ProgressBar value={share} label={progressUnit(book) === 'percent' ? line : `${line}, ${shareText(share)}`} trackColor={trackColor} height={12} stop={false} /> : null}
      {/* An ebook's line is the share itself. */}
      {progressUnit(book) === 'percent' ? null : (
        <Text variant="bodyMedium" color={color}>
          {line}
        </Text>
      )}
    </View>
  )
}

/** The page a book is on, its share of the book and the bar; nothing when neither is known. */
export function BookProgress({ book, color, trackColor, compact = false }: BookProgressProps) {
  const line = progressLine(book, compact)
  if (line === null) return null
  const spoken = progressLine(book) ?? line
  const unit = progressUnit(book)
  const progress = shareOf(book)
  // An ebook's line already is the share.
  const share = progress === null || unit === 'percent' ? null : shareText(progress)
  return (
    <View style={styles.progress}>
      <View style={styles.page}>
        <Text variant="bodyMedium" color={color}>
          {line}
        </Text>
        {share ? (
          <Text variant="figure" color={color}>
            {share}
          </Text>
        ) : null}
      </View>
      {progress !== null ? (
        <ProgressBar value={progress} label={share ? `${spoken}, ${share}` : spoken} trackColor={trackColor} stop={false} />
      ) : null}
    </View>
  )
}

/**
 * A quick sheet for where the reader is, in the book's own unit: the page, or the share of an ebook
 * (as the e-reader shows it). Typed, or dragged along the bar when the total is known.
 * Audiobooks have a sheet of their own, by time. With a `session`, it also ends the sitting being timed.
 */
export function PageSheet({ book, session = null, onClose }: { book: Book; session?: ActiveSession | null; onClose: () => void }) {
  return progressUnit(book) === 'time' ? <ListenedSheet book={book} onClose={onClose} /> : <PositionSheet book={book} session={session} onClose={onClose} />
}

function PositionSheet({ book, session, onClose }: { book: Book; session: ActiveSession | null; onClose: () => void }) {
  const theme = useTheme()
  const library = useLibrary()
  const settings = useSettings()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const pageCount = book.pageCount || null
  const byShare = progressUnit(book) === 'percent' && pageCount !== null
  const [text, setText] = useState(
    book.currentPage === null ? '' : String(byShare && pageCount ? percent(book.currentPage, pageCount) : book.currentPage),
  )
  const [missing, setMissing] = useState(false)
  // As the clock stood when the sheet opened.
  const [clocked] = useState(() => (session ? Math.max(1, minutesOf(session, Date.now())) : 0))
  const forgotten = clocked > FORGOTTEN_MINUTES
  const [minutesText, setMinutesText] = useState(session && !forgotten ? String(clocked) : '')
  const [badMinutes, setBadMinutes] = useState(false)
  const minutes = Number(minutesText)
  const typed = Number(text)
  const max = byShare ? 100 : pageCount
  const page = byShare && pageCount ? pageAtPercent(book, typed, pageCount) : typed
  const tooFar = max !== null && typed > max
  const error = tooFar
    ? byShare
      ? 'No puede pasar del 100 %.'
      : `El libro tiene ${pageCount} páginas.`
    : missing
      ? byShare
        ? 'Escribe el porcentaje que llevas.'
        : 'Escribe la página por la que vas.'
      : null

  const submit = (leave: Leave) => {
    const wrongMinutes = session !== null && (minutes < 1 || minutes > SESSION_MAX_MINUTES)
    setBadMinutes(wrongMinutes)
    if (text === '') return setMissing(true)
    if (tooFar || wrongMinutes) return
    leave(() => {
      if (session) {
        library.recordSession(book.id, session, page, minutes)
        settings.clear(SESSION_KEY)
      } else library.setCurrentPage(book.id, page)
      // A sitting is reading, and so is going forward; going back only corrects the page.
      if (session || page > (book.currentPage ?? 0)) settings.setDayRead(dayKey(Date.now()), true)
      haptic.confirm()
      onClose()
    })
  }

  const discard = () => {
    settings.clear(SESSION_KEY)
    onClose()
  }

  return (
    // The keyboard waits for a tap on the number: the bar may be all that is needed.
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {(leave) => (
        <>
          <View>
            <Text variant="headlineSmall" accessibilityRole="header">
              {byShare ? '¿Qué porcentaje llevas?' : '¿Por qué página vas?'}
            </Text>
            <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
              {book.title}
            </Text>
          </View>
          <View style={styles.entry}>
            <TextInput
              ref={input}
              testID="field-page"
              value={text}
              onChangeText={(next) => {
                setText(next.replace(/[^\d]/g, ''))
                setMissing(false)
              }}
              keyboardType="number-pad"
              maxLength={byShare ? 3 : 6}
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={() => submit(leave)}
              accessibilityLabel={byShare ? 'Porcentaje leído' : 'Página actual'}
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
            {byShare && pageCount ? (
              <Text variant="figure" color={theme.onSurfaceVariant} style={styles.flex}>
                % · pág. {Math.min(page, pageCount)} de {pageCount}
              </Text>
            ) : pageCount ? (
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
          {max !== null ? (
            <Slider
              value={Math.min(typed, max)}
              max={max}
              accessibilityLabel={byShare ? 'Porcentaje leído' : 'Página actual'}
              valueText={byShare ? `${typed} %` : `Página ${typed} de ${max}`}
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
          {session ? (
            <>
              {forgotten ? (
                <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
                  {`La sesión lleva abierta ${formatDuration(clocked)}. Si se te olvidó pararla, pon cuánto leíste.`}
                </Text>
              ) : null}
              <View style={styles.entry}>
                <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
                  Has leído
                </Text>
                <TextInput
                  testID="field-minutes"
                  value={minutesText}
                  onChangeText={(next) => {
                    setMinutesText(digits(next))
                    setBadMinutes(false)
                  }}
                  keyboardType="number-pad"
                  maxLength={4}
                  selectTextOnFocus
                  accessibilityLabel="Minutos leídos"
                  selectionColor={`${theme.primary}55`}
                  cursorColor={theme.primary}
                  style={[
                    styles.timeInput,
                    typescale.titleLarge,
                    tabular,
                    { color: theme.onSurface, backgroundColor: theme.surface, borderColor: badMinutes ? theme.error : theme.primary },
                  ]}
                />
                <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
                  min
                </Text>
              </View>
              {badMinutes ? (
                <Text variant="bodyMedium" color={theme.error} accessibilityLiveRegion="polite">
                  Escribe entre 1 y {SESSION_MAX_MINUTES} minutos.
                </Text>
              ) : null}
            </>
          ) : null}
          <View style={dialogActions}>
            {session ? <Button label="Descartar" variant="text" onPress={() => leave(discard)} style={styles.discard} /> : null}
            <Button label={session ? 'Seguir' : 'Cancelar'} variant="text" onPress={() => leave(onClose)} />
            <Button label="Guardar" onPress={() => submit(leave)} />
          </View>
        </>
      )}
    </DialogFrame>
  )
}

const digits = (text: string) => text.replace(/[^\d]/g, '')
const split = (minutes: number | undefined) =>
  minutes === undefined ? { h: '', m: '' } : { h: String(Math.floor(minutes / 60)), m: String(minutes % 60) }
const join = (h: string, m: string) => Number(h || 0) * 60 + Number(m || 0)

/** Hours and minutes typed side by side. */
function TimeFields({
  label,
  value,
  onChange,
  invalid,
}: {
  label: string
  value: { h: string; m: string }
  onChange: (next: { h: string; m: string }) => void
  invalid: boolean
}) {
  const theme = useTheme()
  const field = [styles.timeInput, typescale.titleLarge, tabular, { color: theme.onSurface, backgroundColor: theme.surface, borderColor: invalid ? theme.error : theme.primary }]
  const common = { keyboardType: 'number-pad' as const, selectTextOnFocus: true, selectionColor: `${theme.primary}55`, cursorColor: theme.primary }
  return (
    <View style={styles.entry}>
      <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.timeLabel}>
        {label}
      </Text>
      <TextInput {...common} value={value.h} maxLength={3} onChangeText={(h) => onChange({ ...value, h: digits(h) })} accessibilityLabel={`${label}, horas`} style={field} />
      <Text variant="bodyLarge" color={theme.onSurfaceVariant}>h</Text>
      <TextInput {...common} value={value.m} maxLength={2} onChangeText={(m) => onChange({ ...value, m: digits(m) })} accessibilityLabel={`${label}, minutos`} style={field} />
      <Text variant="bodyLarge" color={theme.onSurfaceVariant}>min</Text>
    </View>
  )
}

/** Where the reader is in an audiobook, by the time listened, and how long it lasts (asked once, kept). */
function ListenedSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const theme = useTheme()
  const library = useLibrary()
  const settings = useSettings()
  const [listened, setListened] = useState(split(book.listened))
  const [duration, setDuration] = useState(split(book.duration))
  const [tried, setTried] = useState(false)
  const total = join(duration.h, duration.m)
  const at = join(listened.h, listened.m)
  const noTotal = total < 1 || total > DURATION_MAX || Number(duration.m || 0) > 59
  const badAt = Number(listened.m || 0) > 59 || (!noTotal && at > total)
  const error = tried && noTotal
    ? 'Escribe cuánto dura el audiolibro.'
    : badAt
      ? at > total && !noTotal
        ? `Dura ${formatDuration(total)}.`
        : 'Los minutos van de 0 a 59.'
      : null

  const submit = (leave: Leave) => {
    setTried(true)
    if (noTotal || badAt) return
    leave(() => {
      library.setListened(book.id, at, total)
      if (at > (book.listened ?? 0)) settings.setDayRead(dayKey(Date.now()), true)
      haptic.confirm()
      onClose()
    })
  }

  return (
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {(leave) => (
        <>
          <View>
            <Text variant="headlineSmall" accessibilityRole="header">
              ¿Cuánto llevas escuchado?
            </Text>
            <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
              {book.title}
            </Text>
          </View>
          <TimeFields label="Llevas" value={listened} onChange={setListened} invalid={badAt} />
          <TimeFields label="Dura" value={duration} onChange={setDuration} invalid={tried && noTotal} />
          {!noTotal ? (
            <Slider
              value={Math.min(at, total)}
              max={total}
              accessibilityLabel="Tiempo escuchado"
              valueText={`${formatDuration(Math.min(at, total))} de ${formatDuration(total)}`}
              trackColor={theme.surface}
              onChange={(next) => setListened(split(next))}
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
  discard: { marginRight: 'auto' },
  flex: { flex: 1 },
  pill: { borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: 2 },
  leading: { gap: spacing.xs, paddingTop: spacing.sm },
  progress: { paddingTop: spacing.sm, gap: spacing.sm },
  // Wraps instead of squeezing with large text.
  page: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: spacing.sm },
  entry: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  timeLabel: { width: 56 },
  timeInput: { width: 72, minHeight: 52, borderWidth: 2, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 0, textAlign: 'center' },
  input: { width: 120, minHeight: 60, borderWidth: 2, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 0 },
})
