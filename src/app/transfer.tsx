import { useRouter } from 'expo-router'
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { StyleSheet, View, type ScrollViewInstance } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { formatReadingDate } from '@/library/book'
import { useBackupTimes, useLibrary, useSettings } from '@/library/LibraryProvider'
import { BackupError, backupFileName, parseBackup, serializeBackup } from '@/transfer/backup'
import { createDriveClient, DriveError } from '@/transfer/drive'
import { DRIVE_KEYS, driveStatus, runDriveBackup, type DriveStatus } from '@/transfer/drive-backup'
import { fillDetailsInBackground } from '@/transfer/fill-details'
import { EpubError, epubBook, readEpubMetadata } from '@/transfer/epub'
import { pickFiles, pickTextFile, shareTextFile } from '@/transfer/files'
import { onlyNewBooks } from '@/transfer/hardcover-import'
import { connectHardcover, disconnectHardcover, useHardcoverStatus } from '@/search/hardcover-auth'
import { connectGoogleDrive, disconnectGoogleDrive, DriveNotConnectedError, googleDriveAuth } from '@/transfer/google-drive-auth'
import { GoodreadsImportError, parseGoodreadsExport, withoutKnownBooks } from '@/transfer/goodreads'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { enterUp } from '@/ui/motion'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

const CSV_TYPES = ['text/csv', 'text/comma-separated-values', 'application/csv', 'text/plain', 'application/octet-stream']
// Some file managers report EPUBs as generic binaries.
const EPUB_TYPES = ['application/epub+zip', 'application/octet-stream']
const JSON_TYPES = ['application/json', 'text/plain', 'application/octet-stream']

type Busy = 'epub' | 'goodreads' | 'export' | 'restore' | 'drive' | 'hardcover' | null

function books(count: number, adjective = ''): string {
  const one = count === 1
  const noun = one ? 'libro' : 'libros'
  return adjective ? `${count} ${noun} ${one ? adjective : `${adjective}s`}` : `${count} ${noun}`
}

export default function TransferScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const library = useLibrary()
  const settings = useSettings()
  const backupTimes = useBackupTimes()
  const showSnackbar = useSnackbar()
  const [busy, setBusy] = useState<Busy>(null)
  const scroll = useRef<ScrollViewInstance>(null)
  const [report, setReport] = useState<string | null>(null)
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const drive = driveStatus(settings)
  const hardcover = useHardcoverStatus()

  const run = async (kind: Exclude<Busy, null>, task: () => Promise<string | null>) => {
    setBusy(kind)
    try {
      const message = await task()
      if (message) {
        haptic.confirm()
        setReport(message)
        // The report opens at the top: the import buttons sit further down.
        scroll.current?.scrollTo({ y: 0, animated: true })
      }
    } catch (error) {
      if (__DEV__) console.warn(`Transfer (${kind}) failed:`, error)
      showSnackbar(
        error instanceof GoodreadsImportError
          ? 'Ese archivo no es una exportación de Goodreads.'
          : error instanceof BackupError
            ? 'Ese archivo no es una copia de Readium válida. No se cambió nada.'
            : error instanceof DriveNotConnectedError
              ? 'Google Drive se desconectó. Vuelve a conectarlo.'
              : error instanceof DriveError
                ? 'Google Drive no respondió. Inténtalo de nuevo en un rato.'
                : `No se pudo completar. Inténtalo de nuevo.${errorCode(error)}`,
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

  /** Merges a backup into the library; never deletes a book. */
  const applyBackup = (text: string) => {
    const backup = parseBackup(text)
    const { added, updated } = library.merge(backup.books)
    const goals = settings.restoreGoals(backup.goals)
    const goalsLine = goals > 0 ? ` ${goals === 1 ? 'Se recuperó 1 meta anual' : `Se recuperaron ${goals} metas anuales`}.` : ''
    return `Copia restaurada: ${books(added, 'nuevo')} y ${books(updated, 'actualizado')}.${goalsLine} No se borró ningún libro.`
  }

  const restoreBackup = () =>
    run('restore', async () => {
      const text = await pickTextFile(JSON_TYPES)
      return text === null ? null : applyBackup(text)
    })

  const driveClient = () => createDriveClient(googleDriveAuth)

  const restoreFromDrive = () =>
    run('drive', async () => {
      const text = await driveClient().download()
      return text === null ? 'No hay ninguna copia de Readium en este Google Drive.' : applyBackup(text)
    })

  const backUpToDrive = () =>
    run('drive', async () => {
      const snapshot = library.getSnapshot()
      if (snapshot.length === 0) return 'Tu biblioteca está vacía: no hay nada que copiar.'
      const ok = await runDriveBackup({ client: driveClient(), books: snapshot, settings, now: Date.now() })
      if (!ok) throw new DriveError(0)
      return `Copia guardada en Google Drive: ${books(snapshot.length)}.`
    })

  const connectDrive = () =>
    run('drive', async () => {
      const email = await connectGoogleDrive()
      if (email === null) return null
      settings.setText(DRIVE_KEYS.account, email)
      const snapshot = library.getSnapshot()
      if (snapshot.length === 0) {
        // A new phone: offer what this account already saved.
        const remote = await driveClient().find()
        if (remote) {
          showSnackbar(`Hay una copia en Drive del ${formatReadingDate(remote.modifiedAt)}.`, {
            label: 'Restaurar',
            onPress: restoreFromDrive,
          })
        }
        return `Google Drive conectado con ${email}.`
      }
      await runDriveBackup({ client: driveClient(), books: snapshot, settings, now: Date.now() })
      return `Google Drive conectado con ${email}. A partir de ahora tu biblioteca se copia sola.`
    })

  const disconnectDrive = () =>
    run('drive', async () => {
      try {
        await disconnectGoogleDrive()
      } finally {
        for (const key of Object.values(DRIVE_KEYS)) settings.clear(key)
      }
      return 'Google Drive desconectado. La copia que ya estaba en tu Drive sigue ahí.'
    })

  const connectHardcoverAccount = () =>
    run('hardcover', async () =>
      (await connectHardcover())
        ? 'Hardcover conectado. Verás sus valoraciones, y el progreso de lo que leas en Readest u otra app que sincronice con Hardcover.'
        : null,
    )

  const importEpubFiles = () =>
    run('epub', async () => {
      const files = await pickFiles(EPUB_TYPES)
      if (files === null) return null
      const now = Date.now()
      const read = []
      let unreadable = 0
      // One file at a time: only its package file is inflated, then its bytes are released.
      for (const file of files) {
        try {
          read.push(epubBook(readEpubMetadata(await file.bytes()), now))
        } catch (error) {
          if (__DEV__ && !(error instanceof EpubError)) console.warn('EPUB import failed:', file.name, error)
          unreadable += 1
        }
      }
      const fresh = onlyNewBooks(read, library.getSnapshot())
      const { added } = library.merge(fresh)
      if (added > 0) {
        void fillDetailsInBackground(
          library,
          fresh.map((book) => book.id),
        ).then((filled) => {
          if (filled > 0) showSnackbar(`Portadas y sinopsis completadas en ${books(filled)}.`)
        })
      }
      const already = read.length - added
      return [
        added > 0 ? `Añadidos ${books(added)} a Por leer.` : 'No se añadió ningún libro.',
        already > 0 ? `${books(already)} ya estaban en tu biblioteca o repetidos.` : null,
        unreadable > 0 ? `${unreadable === 1 ? '1 archivo no era' : `${unreadable} archivos no eran`} un EPUB válido.` : null,
        added > 0 ? 'Buscando portadas y sinopsis en segundo plano.' : null,
      ]
        .filter(Boolean)
        .join(' ')
    })

  const disconnectHardcoverAccount = () =>
    run('hardcover', async () => {
      await disconnectHardcover()
      return 'Hardcover desconectado.'
    })

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar title="Ajustes" onBack={() => router.back()} scrollY={scrollY} />
      <Animated.ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}>
        {report ? (
          <Animated.View entering={enterUp()} style={[styles.report, { backgroundColor: theme.primaryContainer }]}>
            <Text variant="bodyLarge" color={theme.onPrimaryContainer} accessibilityLiveRegion="polite">
              {report}
            </Text>
          </Animated.View>
        ) : null}

        <Group title="Copia de seguridad">
        <DriveCard status={drive} busy={busy === 'drive'}>
          {drive.account ? (
            <View style={styles.stack}>
              <View style={styles.buttons}>
                <Button label="Copiar ahora" variant="tonal" icon="cloud_upload" onPress={backUpToDrive} style={styles.flex} />
                <Button label="Restaurar" variant="outlined" icon="cloud_download" onPress={restoreFromDrive} style={styles.flex} />
              </View>
              <Button label="Desconectar" variant="text" onPress={disconnectDrive} style={styles.alignStart} />
            </View>
          ) : (
            <Button label="Conectar Google Drive" icon="cloud_upload" size="large" onPress={connectDrive} />
          )}
        </DriveCard>

        <Section
          title="Copia en un archivo"
          body={`Guarda una copia donde tú elijas. Al restaurar se añaden los libros que falten y se conserva la versión más reciente de cada uno.${
            backupTimes.lastExportAt && backupTimes.lastExportAt !== drive.lastBackupAt ? `\n\nÚltima copia: ${formatReadingDate(backupTimes.lastExportAt)}.` : ''
          }`}
          busy={busy === 'export' || busy === 'restore'}
        >
          <View style={styles.buttons}>
            <Button label="Exportar" variant="tonal" icon="save" onPress={exportBackup} style={styles.flex} />
            <Button label="Restaurar" variant="outlined" icon="import_export" onPress={restoreBackup} style={styles.flex} />
          </View>
        </Section>

        </Group>

        <Group title="Cuentas conectadas">
        <Section
          title="Hardcover"
          body={
            !hardcover?.connected
              ? 'Conecta tu cuenta de Hardcover para ver las valoraciones de su comunidad y traer el progreso de lo que lees en Readest u otra app que sincronice con Hardcover. Readium solo lee: nunca cambia nada en tu cuenta.'
              : hardcover.readsProgress
                ? 'Conectado. Las fichas con ISBN muestran su valoración, y los libros que tienes en Leyendo avanzan solos hasta la página que llevas en Hardcover. Nunca retroceden. También puedes elegir qué libros de Readest añadir: aparecen los que lees o has leído en Hardcover y que aún no tienes.'
                : 'Conectado solo para valoraciones. Vuelve a conectar para permitir que Readium lea tu progreso de lectura en Hardcover.'
          }
          busy={busy === 'hardcover' || hardcover === null}
        >
          {hardcover?.connected ? (
            <View style={styles.stack}>
              {hardcover.readsProgress ? (
                <Button label="Elegir libros de Readest" variant="tonal" icon="add" onPress={() => router.push('/hardcover-import')} />
              ) : (
                <Button label="Volver a conectar" variant="tonal" icon="star" onPress={connectHardcoverAccount} />
              )}
              <Button label="Desconectar" variant="text" onPress={disconnectHardcoverAccount} style={styles.alignStart} />
            </View>
          ) : (
            <Button label="Conectar Hardcover" variant="tonal" icon="star" onPress={connectHardcoverAccount} />
          )}
        </Section>

        </Group>

        <Group title="Añadir libros">
        <Section
          title="Desde Goodreads"
          body="En la web de Goodreads entra en My Books → Import and export → Export Library. Descarga el archivo CSV y elígelo aquí. Se importan tus estantes, puntuaciones y fechas de lectura."
          busy={busy === 'goodreads'}
        >
          <Button label="Elegir archivo CSV" variant="tonal" icon="add" onPress={importGoodreads} />
        </Section>

        <Section
          title="Desde archivos EPUB"
          body="Elige los archivos EPUB de los libros que tienes en Readest u otro lector (por ejemplo, en Descargas). Se añaden a Por leer con el título y el autor que trae cada archivo. El archivo no se copia: Readium solo lee su ficha."
          busy={busy === 'epub'}
        >
          <Button label="Elegir archivos EPUB" variant="tonal" icon="add" onPress={importEpubFiles} />
        </Section>
        </Group>
      </Animated.ScrollView>
    </View>
  )
}

/** Android 16 settings group: cards joined by a hairline gap, round only on the group's outer corners. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View>
      <Text variant="titleSmall" color={theme.primary} accessibilityRole="header" style={styles.groupTitle}>
        {title}
      </Text>
      <View style={styles.group}>{children}</View>
    </View>
  )
}

/**
 * The backup that protects the library, first on the page. It asks for attention only while the
 * library is unprotected; once connected it settles into a quiet status.
 */
function DriveCard({ status, busy, children }: { status: DriveStatus; busy: boolean; children: ReactNode }) {
  const theme = useTheme()
  const connected = status.account !== null
  const failed = connected && status.lastError !== null
  const color = connected ? theme.onSurfaceVariant : theme.onPrimaryContainer
  return (
    <View style={[styles.section, { backgroundColor: connected ? theme.surfaceContainerLow : theme.primaryContainer }]}>
      <View style={styles.driveHeader}>
        <Icon
          name={failed ? 'error' : connected ? 'check_circle' : 'cloud_off'}
          size={32}
          filled={connected && !failed}
          color={failed ? theme.error : connected ? theme.primary : theme.onPrimaryContainer}
        />
        <View style={styles.flex}>
          <Text variant="titleLarge" color={connected ? theme.onSurface : theme.onPrimaryContainer}>
            {connected ? 'Google Drive' : 'Protege tu biblioteca'}
          </Text>
          {connected ? (
            <Text variant="bodyMedium" color={failed ? theme.error : theme.onSurfaceVariant}>
              {failed
                ? 'La última copia no se pudo guardar. Se volverá a intentar.'
                : status.lastBackupAt
                  ? `Última copia: ${formatReadingDate(status.lastBackupAt)}`
                  : 'Aún no hay ninguna copia'}
            </Text>
          ) : null}
        </View>
      </View>
      <Text variant="bodyMedium" color={color}>
        {connected
          ? [
              failed && status.lastBackupAt ? `Última copia guardada: ${formatReadingDate(status.lastBackupAt)}.` : null,
              `Conectado como ${status.account}. Al salir de la app, si cambiaste algo, la copia se actualiza sola.`,
            ]
              .filter(Boolean)
              .join(' ')
          : 'Tus libros viven en este teléfono. Conecta Google Drive y se copiarán solos: si lo pierdes o cambias de móvil, los recuperas. Readium usa una carpeta privada y no ve el resto de tu Drive.'}
      </Text>
      <View style={styles.action}>{busy ? <LoadingIndicator size={40} label="Procesando" /> : children}</View>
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
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.xl },
  report: { borderRadius: radius.card, padding: spacing.lg },
  section: { borderRadius: radius.xs, padding: spacing.lg, gap: spacing.sm },
  groupTitle: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  group: { gap: 2, borderRadius: radius.card, overflow: 'hidden' },
  driveHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  action: { marginTop: spacing.sm, minHeight: 56, justifyContent: 'center', alignItems: 'stretch' },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  stack: { gap: spacing.xs },
  // Text buttons line their label up with the card's text.
  alignStart: { alignSelf: 'flex-start', marginLeft: -spacing.md },
})

/** Google sign-in fails with a bare code ("10" = DEVELOPER_ERROR: no OAuth client for this SHA-1); show it. */
function errorCode(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
  return code ? ` (código ${code})` : ''
}
