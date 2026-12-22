import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { BackHandler, StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { GroupDetail } from '@/library/GroupDetail'
import { useBooks, useLibrary, useSettings } from '@/library/LibraryProvider'
import { SeriesSuggestions } from '@/library/MissingInSeries'
import { SERIES_NAME_MAX, seriesGroups, seriesId } from '@/library/series'
import { SeriesOrder } from '@/library/SeriesOrder'
import { keepSeriesName } from '@/transfer/translate-series'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { FieldDialog } from '@/ui/FieldDialog'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { useSnackbar } from '@/ui/Snackbar'
import { useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

/** One saga, its volumes in reading order, which can be changed by dragging them. */
export default function SeriesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const books = useBooks()
  const library = useLibrary()
  const settings = useSettings()
  const showSnackbar = useSnackbar()
  const groups = useMemo(() => seriesGroups(books), [books])
  const named = groups.find((g) => g.id === id)
  // Its name, which is its address, may be translated while the page is open.
  const [seenKey, setSeenKey] = useState(named?.key)
  if (named?.key && named.key !== seenKey) setSeenKey(named.key)
  const group = named ?? (seenKey ? groups.find((g) => g.key === seenKey) : undefined)
  const [renaming, setRenaming] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const canOrder = group !== undefined && group.books.length > 1
  const inOrder = ordering && canOrder

  const showOrder = useCallback(
    (next: boolean) => {
      // The list to drag starts at its top.
      scrollY.set(0)
      setOrdering(next)
    },
    [scrollY],
  )
  useFocusEffect(
    useCallback(() => {
      if (!inOrder) return
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        showOrder(false)
        return true
      })
      return () => back.remove()
    }, [inOrder, showOrder]),
  )

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/series'))

  if (!group) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        <TopBar title="" onBack={goBack} scrollY={scrollY} />
        <View style={styles.flex}>
          <EmptyState icon="auto_stories" title="Esta serie ya no tiene libros" />
        </View>
        <PageNavigationBar active="library" />
      </View>
    )
  }

  const remove = () => {
    const before = library.removeSeries(group.id)
    goBack()
    showSnackbar('Serie eliminada. Tus libros siguen en su estante.', {
      label: 'Deshacer',
      onPress: () => library.restoreMany(before),
    })
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      {inOrder ? (
        <>
          <TopBar
            title={group.name}
            onBack={() => showOrder(false)}
            scrollY={scrollY}
            trailing={<IconButton icon="check" accessibilityLabel="Listo" onPress={() => showOrder(false)} />}
          />
          <SeriesOrder books={group.books} scrollY={scrollY} />
          <PageNavigationBar active="library" />
        </>
      ) : (
        <GroupDetail
          kind="series"
          name={group.name}
          books={group.books}
          onBack={goBack}
          onAdd={() => router.push({ pathname: '/series-books', params: { name: group.name } })}
          suggestions={<SeriesSuggestions group={group} />}
          actions={
            <>
              {canOrder ? <Button label="Cambiar el orden" variant="text" icon="swap_vert" onPress={() => showOrder(true)} /> : null}
              <Button label="Cambiar el nombre" variant="text" icon="edit" onPress={() => setRenaming(true)} />
              <Button label="Eliminar la serie" variant="text" icon="delete" onPress={remove} />
            </>
          }
        />
      )}
      {renaming ? (
        <FieldDialog
          title="Cambiar el nombre"
          supporting="Se cambia en todos los libros de la serie."
          initial={group.name}
          input={{ maxLength: SERIES_NAME_MAX, autoCapitalize: 'sentences' }}
          validate={(name) => (seriesId(name) === '' ? 'Escribe un nombre.' : null)}
          onSubmit={(name) => {
            haptic.confirm()
            setRenaming(false)
            library.renameSeries(group.id, name)
            if (group.key) keepSeriesName(settings, group.key)
            // The name is the address of this screen.
            router.setParams({ id: seriesId(name) })
          }}
          onDismiss={() => setRenaming(false)}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({ flex: { flex: 1 } })
