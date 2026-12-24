import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Book } from '@/library/book'
import { BookGroupRow } from '@/library/BookGroupRow'
import { CollectionNameDialog } from '@/library/CollectionNameDialog'
import type { Collection } from '@/library/collections'
import { bookCount } from '@/library/group'
import { useBooks, useCollectionList, useCollections, useLibrary } from '@/library/LibraryProvider'
import { librarySelection } from '@/library/selection'
import { SERIES_NAME_MAX, seriesGroups, seriesId } from '@/library/series'
import { TOPIC_LABEL, TOPICS, type Topic } from '@/library/topics'
import { Button } from '@/ui/Button'
import { FieldDialog } from '@/ui/FieldDialog'
import { FilterChip } from '@/ui/FilterChip'
import { haptic } from '@/ui/haptics'
import { useSnackbar } from '@/ui/Snackbar'
import { Switch } from '@/ui/Switch'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

const NO_IDS: readonly string[] = []

/** Puts the books chosen in Biblioteca in a series, a collection or some topics. */
export default function AssignScreen() {
  const { kind } = useLocalSearchParams<{ kind: 'series' | 'topics' | 'collection' }>()
  const router = useRouter()
  const showSnackbar = useSnackbar()
  const books = useBooks()
  const ids = useSyncExternalStore(librarySelection.subscribe, librarySelection.get) ?? NO_IDS
  const chosen = useMemo(() => {
    const byId = new Map(books.map((book) => [book.id, book]))
    return ids.flatMap((id) => byId.get(id) ?? [])
  }, [books, ids])

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/library'))
  const finish = (message: string, undo?: () => void) => {
    haptic.confirm()
    goBack()
    librarySelection.clear()
    showSnackbar(message, undo && { label: 'Deshacer', onPress: undo })
  }

  const props = { chosen, finish, goBack }
  return kind === 'topics' ? <ToTopics {...props} /> : kind === 'collection' ? <ToCollection {...props} /> : <ToSeries {...props} />
}

type Props = {
  /** In the order they were ticked. */
  chosen: Book[]
  finish: (message: string, undo?: () => void) => void
  goBack: () => void
}

function ToSeries({ chosen, finish, goBack }: Props) {
  const theme = useTheme()
  const library = useLibrary()
  const books = useBooks()
  const groups = useMemo(() => seriesGroups(books), [books])
  const [numbered, setNumbered] = useState(false)
  const [naming, setNaming] = useState(false)

  const assign = (name: string) => {
    const before = library.assignSeries(
      chosen.map((b) => b.id),
      name,
      { numbered },
    )
    if (before.length === 0) return finish('Ya estaban en esa serie')
    finish(`${bookCount(before.length)} en ${groups.find((g) => g.id === seriesId(name))?.name ?? name.trim()}`, () => library.restoreMany(before))
  }

  return (
    <Page title="Añadir a una serie" goBack={goBack}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: numbered }}
          accessibilityLabel="Numerarlos en el orden en que los marcaste"
          onPress={() => setNumbered(!numbered)}
          style={styles.option}
        >
          <View style={styles.flex}>
            <Text variant="bodyLarge">Numerarlos en orden</Text>
            <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
              El primero que marcaste será el primero de la serie, o seguirá a los que ya tiene.
            </Text>
          </View>
          <Switch value={numbered} />
        </Pressable>
        <Button label="Nueva serie" variant="tonal" icon="add" onPress={() => setNaming(true)} style={styles.start} />
      </View>
      {groups.map((group) => (
        <BookGroupRow
          key={group.id}
          name={group.name}
          detail={bookCount(group.books.length)}
          covers={group.books}
          icon="auto_stories"
          onPress={() => assign(group.name)}
        />
      ))}
      {naming ? (
        <FieldDialog
          title="Nueva serie"
          initial=""
          input={{ maxLength: SERIES_NAME_MAX, autoCapitalize: 'sentences' }}
          validate={(name) => (seriesId(name) === '' ? 'Escribe un nombre.' : null)}
          onSubmit={(name) => {
            setNaming(false)
            assign(name)
          }}
          onDismiss={() => setNaming(false)}
        />
      ) : null}
    </Page>
  )
}

function ToCollection({ chosen, finish, goBack }: Props) {
  const store = useCollections()
  const collections = useCollectionList()
  const books = useBooks()
  const [naming, setNaming] = useState(false)
  const ids = chosen.map((b) => b.id)

  const assign = (collection: Collection) => {
    const added = ids.filter((id) => !collection.bookIds.includes(id))
    if (added.length === 0) return finish('Ya estaban en esa colección')
    store.changeBooks(collection.id, { add: added })
    finish(`${bookCount(added.length)} en ${collection.name}`, () => store.restore(collection))
  }

  return (
    <Page title="Añadir a una colección" goBack={goBack}>
      <View style={styles.header}>
        <Button label="Nueva colección" variant="tonal" icon="add" onPress={() => setNaming(true)} style={styles.start} />
      </View>
      {collections.map((collection) => {
        const inside = books.filter((b) => collection.bookIds.includes(b.id))
        return (
          <BookGroupRow
            key={collection.id}
            name={collection.name}
            detail={bookCount(inside.length)}
            covers={inside}
            icon="collections_bookmark"
            onPress={() => assign(collection)}
          />
        )
      })}
      {naming ? (
        <CollectionNameDialog
          bookIds={ids}
          onClose={() => setNaming(false)}
          onDone={({ id, name }) => finish(`${bookCount(ids.length)} en ${name}`, () => store.remove(id))}
        />
      ) : null}
    </Page>
  )
}

/** A topic shows as on when every chosen book has it; one that only some have says how many. */
function ToTopics({ chosen, finish, goBack }: Props) {
  const theme = useTheme()
  const library = useLibrary()
  const [changes, setChanges] = useState<Partial<Record<Topic, boolean>>>({})
  const having = (topic: Topic) => chosen.filter((b) => b.topics?.includes(topic)).length
  const isOn = (topic: Topic) => changes[topic] ?? having(topic) === chosen.length
  const changed = Object.keys(changes) as Topic[]

  const save = () => {
    const before = library.assignTopics(
      chosen.map((b) => b.id),
      { add: changed.filter((t) => changes[t]), remove: changed.filter((t) => !changes[t]) },
    )
    if (before.length === 0) return finish('Los temas ya estaban así')
    finish(`Temas cambiados en ${bookCount(before.length)}`, () => library.restoreMany(before))
  }

  return (
    <Page
      title={chosen.length === 1 ? 'Temas de 1 libro' : `Temas de ${chosen.length} libros`}
      goBack={goBack}
      trailing={changed.length > 0 ? <Button label="Guardar" variant="text" onPress={save} /> : undefined}
    >
      <View style={styles.header}>
        <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
          Los que marques se añaden a todos. Los demás temas de cada libro se quedan como están.
        </Text>
        <View style={styles.chips}>
          {TOPICS.map((topic) => {
            const some = changes[topic] === undefined && having(topic) > 0 && !isOn(topic)
            return (
              <FilterChip
                key={topic}
                role="checkbox"
                label={some ? `${TOPIC_LABEL[topic]} (${having(topic)})` : TOPIC_LABEL[topic]}
                selected={isOn(topic)}
                onPress={() => setChanges((current) => ({ ...current, [topic]: !isOn(topic) }))}
              />
            )
          })}
        </View>
      </View>
    </Page>
  )
}

function Page({ title, goBack, trailing, children }: { title: string; goBack: () => void; trailing?: ReactNode; children: ReactNode }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar title={title} onBack={goBack} scrollY={scrollY} trailing={trailing} />
      <Animated.ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
      >
        {children}
      </Animated.ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.lg },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  start: { alignSelf: 'flex-start' },
  // Rows 16dp apart keep each 32dp chip a 48dp target.
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.lg },
})
