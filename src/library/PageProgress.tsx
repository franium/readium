import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { NumberDialog } from '@/ui/NumberDialog'
import { PressableScale } from '@/ui/PressableScale'
import { Slider } from '@/ui/Slider'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { useLibrary } from './LibraryProvider'

export function pageLabel(book: Pick<Book, 'currentPage' | 'pageCount'>): string {
  if (book.currentPage === null) return 'Anotar página'
  return book.pageCount ? `Página ${book.currentPage} de ${book.pageCount}` : `Página ${book.currentPage}`
}

const percent = (page: number, pageCount: number) => Math.round((page / pageCount) * 100)

/**
 * Reading progress of a book on Leyendo: drag or tap the slider to set the page, or tap the
 * label to type the exact page. Without a page count only the typed page is available.
 * `tone` picks colours for a detail section or for the primary-container card on Inicio.
 */
export function PageProgress({ book, tone }: { book: Book; tone: 'section' | 'card' }) {
  const theme = useTheme()
  const library = useLibrary()
  const [editing, setEditing] = useState(false)
  const [preview, setPreview] = useState<number | null>(null)
  const pageCount = book.pageCount || null
  const page = preview ?? book.currentPage
  const text = pageLabel({ currentPage: page, pageCount })
  const card = tone === 'card'
  const ink = card ? theme.onPrimaryContainer : theme.onSurface
  const accent = card ? theme.onPrimaryContainer : theme.primary

  return (
    <View style={[styles.box, !card && { backgroundColor: theme.surfaceContainer, padding: spacing.lg }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={page !== null && pageCount ? `${text}, ${percent(page, pageCount)} %` : text}
        accessibilityHint="Escribe la página exacta"
        onPress={() => setEditing(true)}
        pressedScale={0.98}
        rippleColor={theme.ripple}
        style={styles.header}
      >
        <Icon name="menu_book" size={20} color={accent} />
        <Text variant="labelLarge" color={ink} style={styles.flex}>
          {text}
        </Text>
        {page !== null && pageCount ? (
          <Text variant="labelLarge" emphasized color={accent} style={styles.tabular}>
            {percent(page, pageCount)} %
          </Text>
        ) : null}
      </PressableScale>
      {pageCount ? (
        <Slider
          value={book.currentPage ?? 0}
          max={pageCount}
          accessibilityLabel="Página por la que vas"
          formatValue={(value) => `Pág. ${value} · ${percent(value, pageCount)} %`}
          onPreview={setPreview}
          onChange={(value) => {
            library.setCurrentPage(book.id, value)
            haptic.confirm()
          }}
          activeColor={card ? theme.primary : undefined}
          trackColor={card ? theme.surface : undefined}
        />
      ) : null}
      {editing ? <PageDialog book={book} onClose={() => setEditing(false)} /> : null}
    </View>
  )
}

/** Asks for the exact page reached in a book being read. */
export function PageDialog({ book, onClose }: { book: Book; onClose: () => void }) {
  const library = useLibrary()
  const pages = book.pageCount ? `El libro tiene ${book.pageCount} páginas.` : undefined
  return (
    <NumberDialog
      title="¿Por qué página vas?"
      supporting={pages}
      initial={book.currentPage}
      validate={(page) => (book.pageCount && page > book.pageCount ? (pages ?? null) : null)}
      onSubmit={(page) => {
        library.setCurrentPage(book.id, page)
        haptic.tick()
        onClose()
      }}
      onDismiss={onClose}
    />
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: { gap: spacing.xs, borderRadius: radius.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40, borderRadius: radius.sm },
  tabular: { fontVariant: ['tabular-nums'] },
})
