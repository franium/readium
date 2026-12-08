import { useRouter } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { formatReadingDate } from '@/library/book'
import { useBackupTimes, useLibrary, useSettings } from '@/library/LibraryProvider'
import { BackupError, backupFileName, parseBackup, serializeBackup } from '@/transfer/backup'
import { fillDetailsInBackground } from '@/transfer/fill-details'
import { pickTextFile, shareTextFile } from '@/transfer/files'
import { GoodreadsImportError, parseGoodreadsExport, withoutKnownBooks } from '@/transfer/goodreads'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { enterUp } from '@/ui/motion'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'

const CSV_TYPES = ['text/csv', 'text/comma-separated-values', 'application/csv', 'text/plain', 'application/octet-stream']
const JSON_TYPES = ['application/json', 'text/plain', 'application/octet-stream']

type Busy = 'goodreads' | 'export' | 'restore' | null

function books(count: number, adjective = ''): string {
  const one = count === 1
  const noun = one ? 'libro' : 'libros'
  return adjective ? `${count} ${noun} ${one ? adjective : `${adjective}s`}` : `${count} ${noun}`
}

export default function TransferScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const library = useLibrary()
  const settings = useSettings()
  const backupTimes = useBackupTimes()
  const showSnackbar = useSnackbar()
  const [busy, setBusy] = useState<Busy>(null)
  const [report, setReport] = useState<string | null>(null)

  const run = async (kind: Exclude<Busy, null>, task: () => Promise<string | null>) => {
    setBusy(kind)
    try {
      const message = await task()
      if (message) {
        haptic.confirm()
        setReport(message)
      }
    } catch (error) {
      if (__DEV__) console.warn(`Transfer (${kind}) failed:`, error)
      showSnackbar(
        error instanceof GoodreadsImportError
          ? 'Ese archivo no es una exportación de Goodreads.'
          : error instanceof BackupError
            ? 'Ese archivo no es una copia de Readium válida. No se cambió nada.'
            : 'No se pudo completar. Inténtalo de nuevo.',
      )
    } finally {
      setBusy(null)
    }
  }

  const importGoodreads = () =>
    run('goodreads', async () => {
      const text = await pickTextFile(CSV_TYPES)
      if (text === null) return null
      const parsed = parseGoodreadsExport(text)
      const fresh = withoutKnownBooks(parsed.books, library.getSnapshot())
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

  const exportBackup = () =>
    run('export', async () => {
      const now = Date.now()
      const snapshot = library.getSnapshot()
      await shareTextFile(backupFileName(now), serializeBackup(snapshot, now, settings.goals()), 'application/json', 'Guardar copia de Readium')
      backupTimes.markExported(now)
      return null
    })

  const restoreBackup = () =>
    run('restore', async () => {
      const text = await pickTextFile(JSON_TYPES)
      if (text === null) return null
      const backup = parseBackup(text)
      const { added, updated } = library.merge(backup.books)
      const goals = settings.restoreGoals(backup.goals)
      const goalsLine = goals > 0 ? ` ${goals === 1 ? 'Se recuperó 1 meta anual' : `Se recuperaron ${goals} metas anuales`}.` : ''
      return `Copia restaurada: ${books(added, 'nuevo')} y ${books(updated, 'actualizado')}.${goalsLine} No se borró ningún libro.`
    })

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
        <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={() => router.back()} />
        <Text variant="titleLarge" accessibilityRole="header">
          Importar y exportar
        </Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}>
        {report ? (
          <Animated.View entering={enterUp()} style={[styles.report, { backgroundColor: theme.primaryContainer }]}>
            <Text variant="bodyLarge" color={theme.onPrimaryContainer} accessibilityLiveRegion="polite">
              {report}
            </Text>
          </Animated.View>
        ) : null}

        <Section
          title="Desde Goodreads"
          body="En la web de Goodreads entra en My Books → Import and export → Export Library. Descarga el archivo CSV y elígelo aquí. Se importan tus estantes, puntuaciones y fechas de lectura."
          busy={busy === 'goodreads'}
        >
          <Button label="Elegir archivo CSV" icon="add" onPress={importGoodreads} />
        </Section>

        <Section
          title="Copia de seguridad"
          body={`Tus libros viven en este teléfono. Android incluye Readium en la copia automática de Google si la tienes activada, pero una copia propia en Drive o en tus archivos te protege también al cambiar de móvil. Al restaurar se añaden los libros que falten y se conserva la versión más reciente de cada uno.${
            backupTimes.lastExportAt ? `\n\nÚltima copia exportada: ${formatReadingDate(backupTimes.lastExportAt)}.` : ''
          }`}
          busy={busy === 'export' || busy === 'restore'}
        >
          <View style={styles.buttons}>
            <Button label="Exportar copia" variant="tonal" icon="bookmark" onPress={exportBackup} style={styles.flex} />
            <Button label="Restaurar" variant="outlined" icon="import_export" onPress={restoreBackup} style={styles.flex} />
          </View>
        </Section>
      </ScrollView>
    </View>
  )
}

function Section({ title, body, busy, children }: { title: string; body: string; busy: boolean; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={[styles.section, { backgroundColor: theme.surfaceContainerLow }]}>
      <Text variant="titleMedium">{title}</Text>
      <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
        {body}
      </Text>
      <View style={styles.action}>{busy ? <LoadingIndicator size={40} label="Procesando" /> : children}</View>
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
  content: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  report: { borderRadius: radius.card, padding: spacing.lg, marginBottom: spacing.sm },
  section: { borderRadius: radius.card, padding: spacing.lg, gap: spacing.sm },
  action: { marginTop: spacing.sm, minHeight: 56, justifyContent: 'center', alignItems: 'stretch' },
  buttons: { flexDirection: 'row', gap: spacing.sm },
})
