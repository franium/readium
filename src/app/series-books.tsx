import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { SHELF_LABEL } from '@/library/book'
import { BookPicker } from '@/library/BookPicker'
import { bookCount } from '@/library/group'
import { useBooks, useLibrary } from '@/library/LibraryProvider'
import { seriesId } from '@/library/series'
import { useSnackbar } from '@/ui/Snackbar'

/** Ticks the books of a series; a new one exists once it has a book. */
export default function SeriesBooksScreen() {
  const { name = '' } = useLocalSearchParams<{ name: string }>()
  const router = useRouter()
  const library = useLibrary()
  const books = useBooks()
  const showSnackbar = useSnackbar()
  const id = seriesId(name)
  const inSeries = books.filter((book) => book.series && seriesId(book.series.name) === id)
  if (id === '') return <Redirect href="/series" />
  return (
    <BookPicker
      title={name}
      initial={inSeries.map((book) => book.id)}
      // A book is in one series only: say which one it would leave.
      detail={(book) => [SHELF_LABEL[book.shelf], book.series?.name].filter(Boolean).join(' · ')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/series'))}
      onSave={({ add, remove }) => {
        const removed = inSeries.filter((book) => remove.includes(book.id))
        const before = [...library.assignSeries(add, name, { numbered: false }), ...removed]
        for (const book of removed) library.setSeries(book.id, null)
        // Its page is already underneath, unless the series is new.
        if (inSeries.length > 0) router.back()
        else router.replace({ pathname: '/series/[id]', params: { id } })
        showSnackbar(removed.length > 0 ? `Serie cambiada: ${name}` : `${bookCount(before.length)} en ${name}`, {
          label: 'Deshacer',
          onPress: () => library.restoreMany(before),
        })
      }}
    />
  )
}
