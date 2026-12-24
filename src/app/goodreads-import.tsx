import { useLibrary } from '@/library/LibraryProvider'
import { books } from '@/transfer/books-count'
import { pickTextFile } from '@/transfer/files'
import { fillDetailsInBackground } from '@/transfer/fill-details'
import { overLibrary, parseGoodreadsExport, withoutKnownBooks } from '@/transfer/goodreads'
import { Section, TransferPage, useTransferTask } from '@/transfer/TransferPage'
import { Button } from '@/ui/Button'
import { useSnackbar } from '@/ui/Snackbar'

const CSV_TYPES = ['text/csv', 'text/comma-separated-values', 'application/csv', 'text/plain', 'application/octet-stream']

/** Brings the shelves, ratings and dates of a Goodreads export. */
export default function GoodreadsImportScreen() {
  const library = useLibrary()
  const showSnackbar = useSnackbar()
  const { busy, report, run, scroll } = useTransferTask<'goodreads'>()

  const importGoodreads = () =>
    run('goodreads', async () => {
      const text = await pickTextFile(CSV_TYPES)
      if (text === null) return null
      const parsed = parseGoodreadsExport(text)
      const here = library.getSnapshot()
      const fresh = overLibrary(withoutKnownBooks(parsed.books, here), here)
      const { added, updated } = library.merge(fresh)
      const already = parsed.books.length - added - updated
      if (added + updated > 0) {
        // Goodreads exports have no synopsis and often no cover; look them up without blocking.
        void fillDetailsInBackground(
          library,
          fresh.map((book) => book.id),
        ).then((filled) => {
          if (filled > 0) showSnackbar(`Portadas y sinopsis completadas en ${books(filled)}.`)
        })
      }
      return [
        `Importados ${books(added)}${updated > 0 ? `, ${books(updated, 'actualizado')}` : ''}.`,
        already > 0 ? `${books(already)} ya estaban en tu biblioteca.` : null,
        parsed.skipped > 0 ? `${books(parsed.skipped, 'omitido')} (estantes personalizados, filas incompletas o repetidas).` : null,
        added + updated > 0 ? 'Buscando portadas y sinopsis en segundo plano.' : null,
      ]
        .filter(Boolean)
        .join(' ')
    })

  return (
    <TransferPage title="Importar de Goodreads" report={report} scroll={scroll}>
      <Section
        body="En la web de Goodreads entra en My Books → Import and export → Export Library. Descarga el archivo CSV y elígelo aquí. Se importan tus estantes, puntuaciones y fechas de lectura."
        busy={busy === 'goodreads'}
      >
        <Button label="Elegir archivo CSV" variant="tonal" icon="add" onPress={importGoodreads} />
      </Section>
    </TransferPage>
  )
}
