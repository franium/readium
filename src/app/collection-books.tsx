import { useLocalSearchParams, useRouter } from 'expo-router'
import { BookPicker } from '@/library/BookPicker'
import { useCollections } from '@/library/LibraryProvider'

/** Ticks which books of the library belong to a collection. */
export default function CollectionBooksScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const collections = useCollections()
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/groups', params: { view: 'collections' } }))
  return (
    <BookPicker
      title="Elegir libros"
      initial={collections.get(id)?.bookIds}
      onBack={goBack}
      onSave={(changes) => {
        collections.changeBooks(id, changes)
        goBack()
      }}
    />
  )
}
