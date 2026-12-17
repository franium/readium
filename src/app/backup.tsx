import { useSyncExternalStore, type ReactNode } from 'react'
import { View } from 'react-native'
import { formatDateTime } from '@/library/book'
import { useBackupTimes, useCollections, useLibrary, useSettings } from '@/library/LibraryProvider'
import { backupFileName, parseBackup, personalData, restoreKept, serializeBackup } from '@/transfer/backup'
import { books } from '@/transfer/books-count'
import { createDriveClient, DriveError } from '@/transfer/drive'
import { DRIVE_KEYS, driveStatus, runDriveBackup, type DriveStatus } from '@/transfer/drive-backup'
import { pickTextFile, shareTextFile } from '@/transfer/files'
import { connectGoogleDrive, disconnectGoogleDrive, googleDriveAuth } from '@/transfer/google-drive-auth'
import { cardStyles, Section, TransferPage, useTransferTask } from '@/transfer/TransferPage'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'

const JSON_TYPES = ['application/json', 'text/plain', 'application/octet-stream']

/** Keeps the library safe: the automatic copy in Google Drive, and copies in a file. */
export default function BackupScreen() {
  const library = useLibrary()
  const settings = useSettings()
  const collections = useCollections()
  const backupTimes = useBackupTimes()
  const showSnackbar = useSnackbar()
  const { busy, report, run, scroll } = useTransferTask<'export' | 'restore' | 'drive'>()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const drive = driveStatus(settings)

  const exportBackup = () =>
    run('export', async () => {
      const now = Date.now()
      const snapshot = library.getSnapshot()
      await shareTextFile(backupFileName(now), serializeBackup(snapshot, now, settings.goals(), personalData(settings)), 'application/json', 'Guardar copia de Readium')
      backupTimes.markExported(now)
      return null
    })

  /** Merges a backup into the library; never deletes a book. */
  const applyBackup = (text: string) => {
    const backup = parseBackup(text)
    const { added, updated } = library.merge(backup.books)
    const goals = settings.restoreGoals(backup.goals)
    const collected = collections.merge(backup.collections ?? [])
    const profile = settings.restoreProfile(backup.profile ?? {})
    const days = settings.restoreReadDays(backup.readDays ?? [])
    restoreKept(settings, backup.kept ?? {})
    return [
      `Copia restaurada: ${books(added, 'nuevo')} y ${books(updated, 'actualizado')}.`,
      goals > 0 ? `${goals === 1 ? 'Se recuperó 1 meta anual' : `Se recuperaron ${goals} metas anuales`}.` : null,
      collected > 0 ? `${collected === 1 ? 'Se recuperó 1 colección' : `Se recuperaron ${collected} colecciones`}.` : null,
      days > 0 ? `${days === 1 ? 'Se recuperó 1 día de lectura' : `Se recuperaron ${days} días de lectura`}.` : null,
      profile ? 'Tu perfil ha vuelto.' : null,
      'No se borró ningún libro.',
    ]
      .filter(Boolean)
      .join(' ')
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
          showSnackbar(`Hay una copia en Drive del ${formatDateTime(remote.modifiedAt)}.`, {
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

  return (
    <TransferPage title="Copias de seguridad" report={report} scroll={scroll}>
      <DriveCard status={drive} busy={busy === 'drive'}>
        {drive.account ? (
          <View style={cardStyles.stack}>
            <View style={cardStyles.buttons}>
              <Button label="Copiar ahora" variant="tonal" icon="cloud_upload" onPress={backUpToDrive} style={cardStyles.button} />
              <Button label="Restaurar" variant="outlined" icon="cloud_download" onPress={restoreFromDrive} style={cardStyles.button} />
            </View>
            <Button label="Desconectar" variant="text" onPress={disconnectDrive} style={cardStyles.alignStart} />
          </View>
        ) : (
          <Button label="Conectar Google Drive" icon="cloud_upload" size="large" onPress={connectDrive} />
        )}
      </DriveCard>

      <Section
        title="Copia en un archivo"
        body={`Guarda una copia donde tú elijas. Al restaurar se añaden los libros que falten y se conserva la versión más reciente de cada uno.${
          backupTimes.lastExportAt && backupTimes.lastExportAt !== drive.lastBackupAt ? `\n\nÚltima copia: ${formatDateTime(backupTimes.lastExportAt)}.` : ''
        }`}
        busy={busy === 'export' || busy === 'restore'}
      >
        <View style={cardStyles.buttons}>
          <Button label="Exportar" variant="tonal" icon="save" onPress={exportBackup} style={cardStyles.button} />
          <Button label="Restaurar" variant="outlined" icon="import_export" onPress={restoreBackup} style={cardStyles.button} />
        </View>
      </Section>
    </TransferPage>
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
    <View style={[cardStyles.section, { backgroundColor: connected ? theme.surfaceContainerLow : theme.primaryContainer }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Icon
          name={failed ? 'error' : connected ? 'check_circle' : 'cloud_off'}
          size={32}
          filled={connected && !failed}
          color={failed ? theme.error : connected ? theme.primary : theme.onPrimaryContainer}
        />
        <View style={cardStyles.flex}>
          <Text variant="titleLarge" color={connected ? theme.onSurface : theme.onPrimaryContainer}>
            {connected ? 'Google Drive' : 'Protege tu biblioteca'}
          </Text>
          {connected ? (
            // On a line of its own: inside a sentence, an address breaks in two.
            <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1} ellipsizeMode="middle">
              {status.account}
            </Text>
          ) : null}
          {connected ? (
            <Text variant="bodyMedium" color={failed ? theme.error : theme.onSurfaceVariant}>
              {failed
                ? 'La última copia no se pudo guardar. Se volverá a intentar.'
                : status.lastBackupAt
                  ? `Última copia: ${formatDateTime(status.lastBackupAt)}`
                  : 'Aún no hay ninguna copia'}
            </Text>
          ) : null}
        </View>
      </View>
      <Text variant="bodyMedium" color={color}>
        {connected
          ? [
              failed && status.lastBackupAt ? `Última copia guardada: ${formatDateTime(status.lastBackupAt)}.` : null,
              'Al salir de la app, si cambiaste algo, la copia se actualiza sola, como mucho cada media hora.',
            ]
              .filter(Boolean)
              .join(' ')
          : 'Tus libros viven en este teléfono. Conecta Google Drive y se copiarán solos: si lo pierdes o cambias de móvil, los recuperas. Readium usa una carpeta privada y no ve el resto de tu Drive.'}
      </Text>
      <View style={cardStyles.action}>{busy ? <LoadingIndicator size={40} label="Procesando" /> : children}</View>
    </View>
  )
}
