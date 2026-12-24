import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { Appear } from '@/ui/Appear'
import { Button } from '@/ui/Button'
import { ButtonGroup } from '@/ui/ButtonGroup'
import { EmptyState } from '@/ui/EmptyState'
import { FieldDialog } from '@/ui/FieldDialog'
import { enterFromSide } from '@/ui/motion'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import type { Book } from './book'
import { BookGroupRow } from './BookGroupRow'
import { CollectionNameDialog } from './CollectionNameDialog'
import { groupSummary } from './group'
import { useBooks, useCollectionList } from './LibraryProvider'
import { SERIES_NAME_MAX, seriesGroups, seriesId, seriesStage } from './series'

export type GroupsView = 'series' | 'collections'

const VIEWS = {
  series: {
    title: 'Series',
    icon: 'auto_stories',
    create: 'Nueva serie',
    emptyTitle: 'Tus series, juntas',
    emptyBody:
      'Readium busca la serie de tus libros poco a poco, mientras usas la app con conexión. Si falta alguna, créala con Nueva o ponla desde la ficha del libro.',
  },
  collections: {
    title: 'Colecciones',
    icon: 'collections_bookmark',
    create: 'Nueva colección',
    emptyTitle: 'Agrupa tus libros a tu manera',
    emptyBody:
      'Los que quieres releer, los del verano… Pulsa Nueva para crear la primera. Un libro puede estar en varias colecciones sin salir de su estante.',
  },
} as const

/** The parts of the list of series, in order. */
const STAGES = [
  { stage: 'following', heading: 'Las que sigues' },
  { stage: 'waiting', heading: 'Por empezar' },
  { stage: 'upToDate', heading: 'Al día' },
] as const

type Group = { id: string; name: string; books: readonly Book[]; covers: readonly Book[] }

/** The library's series and the reader's collections, one at a time. */
export function GroupsPage({ initialView }: { initialView: GroupsView }) {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const collections = useCollectionList()
  const [view, setView] = useState(initialView)
  const [switched, setSwitched] = useState(false)
  const [creating, setCreating] = useState(false)
  const { title, icon, create, emptyTitle, emptyBody } = VIEWS[view]

  const series = useMemo(() => seriesGroups(books), [books])
  const groups = useMemo((): Group[] => {
    if (view === 'series') return series.map(({ id, name, books: volumes }) => ({ id, name, books: volumes, covers: volumes }))
    const byId = new Map(books.map((book) => [book.id, book]))
    return collections.map(({ id, name, bookIds }) => {
      const inside = bookIds.flatMap((bookId) => byId.get(bookId) ?? [])
      // The latest added go on top.
      return { id, name, books: inside, covers: inside.slice(-3).reverse() }
    })
  }, [view, series, books, collections])

  // Several lists in one: a heading is a row too. With only one kind of series there is nothing to part.
  const rows = useMemo((): (Group | { heading: string })[] => {
    if (view !== 'series') return groups
    const parts = STAGES.map(({ stage, heading }) => ({ heading, inside: groups.filter((group) => seriesStage(group) === stage) })).filter(
      ({ inside }) => inside.length > 0,
    )
    return parts.length < 2 ? groups : parts.flatMap(({ heading, inside }) => [{ heading }, ...inside])
  }, [view, groups])

  const open = (id: string) =>
    router.push(view === 'series' ? { pathname: '/series/[id]', params: { id } } : { pathname: '/collection/[id]', params: { id } })

  const show = (next: GroupsView) => {
    // Each list starts at its top.
    scrollY.set(0)
    setSwitched(true)
    setView(next)
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        prominent
        title={title}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/library'))}
        scrollY={scrollY}
        trailing={<Button label="Nueva" accessibilityLabel={create} icon="add" onPress={() => setCreating(true)} style={styles.create} />}
        below={
          <ButtonGroup
            accessibilityLabel="Ver"
            value={view}
            onChange={show}
            options={[
              { value: 'series', label: VIEWS.series.title },
              { value: 'collections', label: VIEWS.collections.title },
            ]}
          />
        }
      />
      <Appear
        key={view}
        entering={switched ? enterFromSide(view === 'collections' ? 'forward' : 'back') : undefined}
        style={styles.flex}
      >
        <Animated.FlatList
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          data={rows}
          keyExtractor={(row) => ('heading' in row ? `heading:${row.heading}` : row.id)}
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<EmptyState icon={icon} title={emptyTitle} body={emptyBody} />}
          renderItem={({ item }) => {
            if ('heading' in item) {
              return (
                <Text variant="titleLarge" accessibilityRole="header" style={styles.heading}>
                  {item.heading}
                </Text>
              )
            }
            const { detail, read, total } = groupSummary(item.books)
            return (
              <BookGroupRow
                name={item.name}
                detail={detail}
                covers={item.covers}
                icon={icon}
                progress={{ read, total }}
                onPress={() => open(item.id)}
              />
            )
          }}
        />
      </Appear>
      <PageNavigationBar active="library" />
      {creating && view === 'collections' ? (
        <CollectionNameDialog onClose={() => setCreating(false)} onDone={(collection) => open(collection.id)} />
      ) : null}
      {creating && view === 'series' ? (
        <FieldDialog
          title={create}
          supporting="Después eliges sus libros."
          submitLabel="Siguiente"
          initial=""
          input={{ maxLength: SERIES_NAME_MAX, autoCapitalize: 'sentences' }}
          validate={(name) => {
            const id = seriesId(name)
            if (id === '') return 'Escribe un nombre.'
            return series.some((group) => group.id === id) ? 'Ya tienes una serie con ese nombre.' : null
          }}
          onSubmit={(name) => {
            setCreating(false)
            router.push({ pathname: '/series-books', params: { name: name.trim() } })
          }}
          onDismiss={() => setCreating(false)}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  create: { paddingLeft: spacing.md, paddingRight: spacing.lg },
  heading: { paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, paddingBottom: spacing.md },
  list: { paddingTop: spacing.sm, paddingBottom: spacing.xl },
})
