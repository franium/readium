import { useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FlatList, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { authorsLine, type Book } from '@/library/book'
import { useLibrary } from '@/library/LibraryProvider'
import { hardcoverSession } from '@/search/hardcover-auth'
import { HardcoverSignedOutError } from '@/search/hardcover-session'
import { fetchHardcoverLibrary, fromHardcoverLibrary, onlyNewBooks, readYear, readYearsOf } from '@/transfer/hardcover-import'
import { HardcoverScopeError } from '@/transfer/hardcover-progress'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { PressableScale } from '@/ui/PressableScale'
import { RatingStars } from '@/ui/RatingStars'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'

type State = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; books: Book[] }

function errorMessage(error: unknown): string {
  if (error instanceof HardcoverScopeError) return 'Vuelve a conectar Hardcover para permitir que Readium lea tu biblioteca.'
  if (error instanceof HardcoverSignedOutError) return 'Hardcover se desconectó. Vuelve a conectarlo.'
  return 'Hardcover no respondió. Inténtalo de nuevo en un rato.'
}

/** Books without a finish date in Hardcover. */
const UNDATED = 'undated'
type YearFilter = number | typeof UNDATED | null

function shelfLine(book: Book): string {
  if (book.shelf === 'reading') return book.currentPage ? `Leyendo · página ${book.currentPage}` : 'Leyendo'
  return book.finishedAt === null ? 'Leído sin fecha' : `Leído en ${new Date(book.finishedAt).getFullYear()}`
}

/** Picks which Hardcover books to add: Hardcover cannot tell which ones came from Readest, the user can. */
export default function HardcoverImportScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [year, setYear] = useState<YearFilter>(null)
  const [now] = useState(() => Date.now())
  const all = useMemo(() => (state.kind === 'ready' ? state.books : []), [state])
  const years = useMemo(() => readYearsOf(all, now), [all, now])
  const hasUndated = useMemo(() => all.some((book) => readYear(book, now) === null), [all, now])
  const visible = useMemo(
    () =>
      year === null ? all : all.filter((book) => readYear(book, now) === (year === UNDATED ? null : year)),
    [all, year, now],
  )
  const allVisibleChecked = visible.length > 0 && visible.every((book) => selected.has(book.id))

  const toggleAllVisible = () => {
    haptic.toggle()
    setSelected((current) => {
      const next = new Set(current)
      for (const book of visible) {
        if (allVisibleChecked) next.delete(book.id)
        else next.add(book.id)
      }
      return next
    })
  }

  const fetchBooks = useCallback(async (): Promise<State> => {
    try {
      const token = await hardcoverSession.accessToken()
      if (!token) throw new HardcoverSignedOutError()
      const imported = fromHardcoverLibrary(await fetchHardcoverLibrary((url, init) => fetch(url, init), token))
      return { kind: 'ready', books: onlyNewBooks(imported, library.getSnapshot()) }
    } catch (error) {
      if (__DEV__) console.warn('Hardcover import failed:', error instanceof Error ? error.message : error)
      return { kind: 'error', message: errorMessage(error) }
    }
  }, [library])

  useEffect(() => {
    let alive = true
    void fetchBooks().then((next) => {
      if (alive) setState(next)
    })
    return () => {
      alive = false
    }
  }, [fetchBooks])

  const retry = () => {
    setState({ kind: 'loading' })
    void fetchBooks().then(setState)
  }

  const toggle = (id: string) => {
    haptic.toggle()
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const importBooks = (books: readonly Book[]) => {
    // Check again against the library as it is now: never touch a book already saved.
    const chosen = onlyNewBooks(books, library.getSnapshot())
    const { added } = library.merge(chosen)
    haptic.confirm()
    showSnackbar(added === 1 ? 'Añadido 1 libro desde Hardcover.' : `Añadidos ${added} libros desde Hardcover.`)
    router.back()
  }

  const count = selected.size

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
        <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={() => router.back()} />
        <Text variant="titleLarge" accessibilityRole="header">
          Libros de Hardcover
        </Text>
      </View>

      {state.kind === 'loading' ? (
        <View style={styles.center}>
          <LoadingIndicator />
        </View>
      ) : state.kind === 'error' ? (
        <View style={[styles.center, styles.message]}>
          <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.centerText}>
            {state.message}
          </Text>
          <Button label="Reintentar" variant="tonal" onPress={retry} />
        </View>
      ) : state.books.length === 0 ? (
        <View style={[styles.center, styles.message]}>
          <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.centerText}>
            Ya tienes todos los libros que lees o has leído en Hardcover.
          </Text>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(book) => book.id}
          contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
          ListHeaderComponent={
            <View style={styles.header}>
              <Text variant="bodyLarge" color={theme.onSurfaceVariant} style={styles.intro}>
                Marca los que lees o has leído en Readest. Los más recientes van primero. Solo se añaden: no se cambia
                ningún libro que ya tengas.
              </Text>
              {years.length + (hasUndated ? 1 : 0) > 1 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Filtrar por año"
                  contentContainerStyle={styles.chips}
                >
                  <FilterChip label="Todos los años" selected={year === null} onPress={() => setYear(null)} />
                  {years.map((value) => (
                    <FilterChip key={value} label={String(value)} selected={year === value} onPress={() => setYear(value)} />
                  ))}
                  {hasUndated ? (
                    <FilterChip label="Sin fecha" selected={year === UNDATED} onPress={() => setYear(UNDATED)} />
                  ) : null}
                </ScrollView>
              ) : null}
              <View style={styles.actions}>
                <Button
                  label={`Importar todos (${visible.length})`}
                  variant="tonal"
                  icon="add"
                  onPress={() => importBooks(visible)}
                />
                <Button
                  label={allVisibleChecked ? 'Desmarcar todos' : 'Marcar todos'}
                  variant="text"
                  icon="done_all"
                  onPress={toggleAllVisible}
                />
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const checked = selected.has(item.id)
            return (
              <PressableScale
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={`${item.title}, ${authorsLine(item.authors)}, ${shelfLine(item)}${item.rating ? `, ${item.rating} de 5` : ''}`}
                onPress={() => toggle(item.id)}
                pressedScale={0.98}
                rippleColor={theme.ripple}
                style={styles.row}
              >
                <Cover uri={item.coverUrl} title={item.title} width={48} />
                <View style={styles.text}>
                  <Text variant="titleMedium" numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
                    {authorsLine(item.authors)}
                  </Text>
                  <View style={styles.meta}>
                    <Text variant="bodySmall" color={theme.onSurfaceVariant}>
                      {shelfLine(item)}
                    </Text>
                    {item.rating ? <RatingStars value={item.rating} size={14} /> : null}
                  </View>
                </View>
                {checked ? (
                  <Icon name="check_circle" size={28} color={theme.primary} filled />
                ) : (
                  <View style={[styles.unchecked, { borderColor: theme.outline }]} />
                )}
              </PressableScale>
            )
          }}
        />
      )}

      {state.kind === 'ready' && count > 0 ? (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.md, backgroundColor: theme.surfaceContainer }]}>
          <Button
            label={count === 1 ? 'Importar 1 libro' : `Importar ${count} libros`}
            icon="add"
            size="large"
            onPress={() => importBooks(all.filter((book) => selected.has(book.id)))}
          />
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  message: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  centerText: { textAlign: 'center' },
  header: { gap: spacing.sm, paddingBottom: spacing.xs },
  intro: { paddingHorizontal: spacing.lg },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: 88,
  },
  text: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  unchecked: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, margin: 2 },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
})
