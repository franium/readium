import { FieldDialog } from '@/ui/FieldDialog'
import { haptic } from '@/ui/haptics'
import { COLLECTION_NAME_MAX, type Collection } from './collections'
import { useCollections } from './LibraryProvider'

type Props = {
  /** Renames this collection; without it, creates one. */
  collection?: Collection
  /** Books a new collection starts with. */
  bookIds?: readonly string[]
  onDone?: (collection: Collection) => void
  onClose: () => void
}

export function CollectionNameDialog({ collection, bookIds, onDone, onClose }: Props) {
  const collections = useCollections()
  return (
    <FieldDialog
      title={collection ? 'Cambiar el nombre' : 'Nueva colección'}
      supporting={collection ? undefined : 'Por ejemplo: «Para releer» o «Verano».'}
      initial={collection?.name ?? ''}
      input={{ maxLength: COLLECTION_NAME_MAX, autoCapitalize: 'sentences' }}
      validate={(name) => collections.nameProblem(name, collection?.id)}
      onSubmit={(name) => {
        haptic.confirm()
        onClose()
        if (collection) collections.rename(collection.id, name)
        else onDone?.(collections.create(name, bookIds))
      }}
      onDismiss={onClose}
    />
  )
}
