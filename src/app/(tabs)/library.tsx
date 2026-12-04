import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { booksOnShelf, SHELF_LABEL, SHELVES, shelfCounts, type Shelf } from '@/library/book'
import { BookRow } from '@/library/BookRow'
import { useBooks } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { ButtonGroup } from '@/ui/ButtonGroup'
import { EmptyState } from '@/ui/EmptyState'
import type { IconName } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { enterFromSide } from '@/ui/motion'
import { RatingStars } from '@/ui/RatingStars'
import { Screen } from '@/ui/Screen'
import { spacing } from '@/ui/theme'

const EMPTY: Record<Shelf, { icon: IconName; title: string; body: string }> = {
  reading: {
    icon: 'auto_stories',
    title: 'No estás leyendo nada',
    body: 'Cuando empieces un libro, márcalo como Leyendo desde su ficha.',
  },
  want: {
    icon: 'bookmark',
    title: 'Tu lista está vacía',
    body: 'Guarda aquí los libros que quieres leer. Búscalos y pulsa el marcador.',
  },
  read: {
    icon: 'done_all',
    title: 'Aún no has terminado ninguno',
    body: 'Los libros que marques como leídos aparecerán aquí con tu puntuación.',
  },
}

function isShelf(value: unknown): value is Shelf {
  return typeof value === 'string' && (SHELVES as readonly string[]).includes(value)
}

export default function LibraryScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ shelf?: string }>()
  const books = useBooks()
  const counts = shelfCounts(books)
  const [selected, setSelected] = useState<{ shelf: Shelf; direction: 'forward' | 'back' } | null>(null)
  // A new shelf link (from Inicio) wins over the last manual choice.
  const [linkedShelf, setLinkedShelf] = useState(params.shelf)
  if (params.shelf !== linkedShelf) {
    setLinkedShelf(params.shelf)
    setSelected(null)
  }
  const shelf: Shelf =
    selected?.shelf ?? (isShelf(params.shelf) ? params.shelf : counts.reading > 0 ? 'reading' : 'want')
  const direction = selected?.direction ?? 'forward'
  const visible = booksOnShelf(books, shelf)
  const empty = EMPTY[shelf]

  return (
    <Screen
      title="Mis libros"
      trailing={
        <IconButton icon="import_export" accessibilityLabel="Importar y exportar" onPress={() => router.push('/transfer')} />
      }
    >
      <View style={styles.group}>
        <ButtonGroup
          accessibilityLabel="Estante"
          value={shelf}
          onChange={(next) =>
            setSelected({ shelf: next, direction: SHELVES.indexOf(next) > SHELVES.indexOf(shelf) ? 'forward' : 'back' })
          }
          options={SHELVES.map((value) => ({ value, label: SHELF_LABEL[value], count: counts[value] }))}
        />
      </View>
      <Animated.View key={shelf} entering={enterFromSide(direction)} style={styles.flex}>
        {visible.length === 0 ? (
          <EmptyState
            icon={empty.icon}
            title={empty.title}
            body={empty.body}
            action={<Button label="Buscar libros" variant="tonal" icon="search" onPress={() => router.navigate('/search')} />}
          />
        ) : (
          <FlatList
            data={visible}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <BookRow
                book={item}
                onPress={() => router.push({ pathname: '/book/[id]', params: { id: item.id } })}
                meta={item.rating !== null ? <RatingStars value={item.rating} size={16} /> : null}
              />
            )}
          />
        )}
      </Animated.View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  list: { paddingTop: spacing.sm, paddingBottom: spacing.xxl },
})
