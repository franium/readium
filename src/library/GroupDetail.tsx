import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { Appear } from '@/ui/Appear'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { useOpenBook } from '@/ui/cover-flight'
import { EmptyState } from '@/ui/EmptyState'
import { Icon } from '@/ui/Icon'
import { enterUp } from '@/ui/motion'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import type { Book, Shelf } from './book'
import { bookCount, groupAuthor, groupSize, groupSummary, nextInGroup } from './group'
import { titleInSeries, volumeLabel } from './series'

const KINDS = {
  series: { label: 'Serie', list: 'Orden de lectura', icon: 'auto_stories' },
  collection: { label: 'Colección', list: 'Libros', icon: 'collections_bookmark' },
} as const

type Kind = keyof typeof KINDS

type Props = {
  kind: Kind
  name: string
  /** In the order they are read. */
  books: readonly Book[]
  onBack: () => void
  onAdd: () => void
  /** Right under its books, such as the volumes still missing. */
  suggestions?: ReactNode
  /** What else can be done with the group, under its books. */
  actions: ReactNode
}

/** The page of a series or a collection: how far the reader is, what comes next, and its books. */
export function GroupDetail({ kind, name, books, onBack, onAdd, suggestions, actions }: Props) {
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const { list, icon } = KINDS[kind]
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title=""
        onBack={onBack}
        scrollY={scrollY}
        trailing={<Button label="Añadir libro" icon="add" variant="text" size="small" onPress={onAdd} style={[styles.add, { backgroundColor: theme.surfaceContainerLow }]} />}
      />
      <Animated.FlatList
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        data={books}
        keyExtractor={(book) => book.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <Summary kind={kind} name={name} books={books} />
            {books.length > 0 ? (
              <View style={styles.listHeader}>
                <Text variant="titleLarge" accessibilityRole="header" style={styles.flex}>
                  {list}
                </Text>
                <Text variant="labelLarge" color={theme.onSurfaceVariant}>
                  {bookCount(books.length)}
                </Text>
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          <EmptyState icon={icon} title="Aún no tiene libros" body="Pulsa Añadir libro para elegirlos de tu biblioteca." />
        }
        renderItem={({ item }) => <VolumeCard book={item} numbered={kind === 'series'} />}
        ListFooterComponent={
          <>
            {suggestions}
            <View style={styles.actions}>{actions}</View>
          </>
        }
      />
      <PageNavigationBar active="library" />
    </View>
  )
}

function Summary({ kind, name, books }: Pick<Props, 'kind' | 'name' | 'books'>) {
  const theme = useTheme()
  const { open } = useOpenBook()
  const { read, total } = groupSummary(books)
  const progress = `${read} de ${total} ${total === 1 ? 'leído' : 'leídos'} · ${Math.round((read / total) * 100)} %`
  const next = nextInGroup(books)
  const nextName = next && ((kind === 'series' && next.book.series && volumeLabel(next.book.series)) || titleInSeries(next.book.title, next.book.series))
  return (
    <Appear entering={enterUp()} style={[styles.summary, { backgroundColor: theme.primaryContainer }]}>
      <View style={styles.names}>
        <Text variant="labelLarge" color={theme.onPrimaryContainer}>
          {[KINDS[kind].label, groupAuthor(books)].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="headlineMedium" emphasized accessibilityRole="header" color={theme.onPrimaryContainer}>
          {name}
        </Text>
        <Text variant="bodyMedium" color={theme.onPrimaryContainer}>
          {groupSize(books)}
        </Text>
      </View>
      {total > 0 ? (
        <View style={styles.progress}>
          <Text variant="figure" color={theme.onPrimaryContainer}>
            {progress}
          </Text>
          <ProgressBar value={read / total} label={progress} trackColor={theme.inset} />
        </View>
      ) : null}
      {next ? (
        <Button
          label={`${next.started ? 'Continuar con' : 'Empezar por'} ${nextName}`}
          icon="auto_stories"
          size="large"
          onPress={() => open(next.book)}
        />
      ) : null}
    </Appear>
  )
}

/** The shelf said of one book. */
const STATUS: Record<Shelf, string> = { reading: 'Leyendo', want: 'Por leer', read: 'Leído', dropped: 'Dejado' }

const COVER = 72

function VolumeCard({ book, numbered }: { book: Book; numbered: boolean }) {
  const theme = useTheme()
  const { coverRef, open } = useOpenBook()
  const title = titleInSeries(book.title, book.series)
  const position = numbered && book.series ? volumeLabel(book.series) : null
  const meta = [book.publishedYear, book.pageCount ? `${book.pageCount} páginas` : null].filter(Boolean).join(' · ')
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[position, title, STATUS[book.shelf], meta].filter(Boolean).join(', ')}
      accessibilityHint="Abre el detalle del libro"
      onPress={() => open(book)}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={[styles.card, { backgroundColor: theme.surfaceContainerLow }]}
    >
      <Cover ref={coverRef} uri={book.coverUrl} title={book.title} width={COVER} />
      <View style={styles.text}>
        <View style={styles.pills}>
          {position ? <Pill label={position} background={theme.secondaryContainer} color={theme.onSecondaryContainer} /> : null}
          <Pill label={STATUS[book.shelf]} background={theme.surfaceContainerHigh} color={theme.onSurfaceVariant} />
        </View>
        <Text variant="titleLarge" numberOfLines={3}>
          {title}
        </Text>
        {meta ? (
          <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
            {meta}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron_right" />
    </PressableScale>
  )
}

function Pill({ label, background, color }: { label: string; background: string; color: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: background }]}>
      <Text variant="labelMedium" color={color}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  add: { paddingLeft: spacing.md, paddingRight: spacing.lg },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.md },
  summary: { borderRadius: radius.xl, padding: spacing.xl, gap: spacing.gutter },
  names: { gap: spacing.xs },
  progress: { gap: spacing.sm },
  listHeader: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md, paddingTop: spacing.xl },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  text: { flex: 1, gap: spacing.xs },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pill: { borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: spacing.xs },
  // The text buttons' own padding would push their labels in from the gutter.
  actions: { alignItems: 'flex-start', marginLeft: -spacing.md, paddingTop: spacing.sm },
})
