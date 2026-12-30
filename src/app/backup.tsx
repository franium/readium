import { useRouter } from 'expo-router'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { View } from 'react-native'
import { formatDateTime } from '@/library/book'
import { useBackupTimes, useCollections, useLibrary, useSettings } from '@/library/LibraryProvider'
import { backupFileName, parseBackup, personalData, restoreKept, serializeBackup } from '@/transfer/backup'
import { books } from '@/transfer/books-count'
import { createDriveClient, DRIVE_VERSIONS, DriveError, type RemoteBackup } from '@/transfer/drive'
import { DRIVE_KEYS, driveStatus, findForeignCopy, markDriveRestored, runDriveBackup, type DriveStatus } from '@/transfer/drive-backup'
import { pickTextFile, shareTextFile } from '@/transfer/files'
import { connectGoogleDrive, disconnectGoogleDrive, googleDriveAuth } from '@/transfer/google-drive-auth'
import { cardStyles, Section, TransferPage, useTransferTask } from '@/transfer/TransferPage'
import { Button } from '@/ui/Button'
import { ConfirmDialog, Dialog, dialogActions, DialogFrame } from '@/ui/Dialog'
import { Icon } from '@/ui/Icon'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'

const JSON_TYPES = ['application/json', 'text/plain', 'application/octet-stream']

const FOUND_COPY = 'Este Google Drive ya tiene una copia de Readium. Elige abajo qué hacer con ella.'

/** Keeps the library safe: the automatic copy in Google Drive, and copies in a file. Also the way to a Goodreads export. */
export default function BackupScreen() {
  const router = useRouter()
  const library = useLibrary()
  const settings = useSettings()
  const collections = useCollections()
  const backupTimes = useBackupTimes()
  /** The time of the copy just shared, until the reader says whether it was saved. */
  const [shared, setShared] = useState<number | null>(null)
  const [replacing, setReplacing] = useState(false)
  /** The copies on Drive to choose from. */
  const [versions, setVersions] = useState<RemoteBackup[] | null>(null)
  const { busy, report, run, scroll } = useTransferTask<'export' | 'restore' | 'drive'>()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const drive = driveStatus(settings)

  const exportBackup = () =>
    run('export', async () => {
      const now = Date.now()
      const snapshot = library.getSnapshot()
      await shareTextFile(backupFileName(now), serializeBackup(snapshot, now, settings.goals(), personalData(settings)), 'application/json', 'Guardar copia de Readium')
      // Android does not say whether the reader shared the file or closed the sheet.
      setShared(now)
      return null
    })

  /** Merges a backup into the library; never deletes a book. */
  const applyBackup = (text: string) => {
    const backup = parseBackup(text)
    const { added, updated } = library.merge(backup.books, { complete: backup.complete })
    const goals = settings.restoreGoals(backup.goals)
    const collected = collections.merge(backup.collections ?? [])
    const habits = settings.restoreHabits(backup.habits ?? {})
    const profile = settings.restoreProfile(backup.profile ?? {})
    const days = settings.restoreReadDays(backup.readDays ?? [])
    restoreKept(settings, backup.kept ?? {})
    return [
      `Copia restaurada: ${books(added, 'nuevo')} y ${books(updated, 'actualizado')}.`,
      goals > 0 ? `${goals === 1 ? 'Se recuperó 1 meta anual' : `Se recuperaron ${goals} metas anuales`}.` : null,
      habits > 0 ? `${habits === 1 ? 'Se recuperó 1 meta diaria' : `Se recuperaron ${habits} metas diarias`}.` : null,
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
      const found = await driveClient().list()
      if (found.length > 1) {
        setVersions(found)
        return null
      }
      if (found[0]) return restoreVersion(found[0])
      settings.clear(DRIVE_KEYS.foundAt)
      return 'No hay ninguna copia de Readium en este Google Drive.'
    })

  const restoreVersion = async ({ id }: RemoteBackup) => {
    const text = await driveClient().download(id)
    if (text === null) throw new DriveError(404)
    const restored = applyBackup(text)
    markDriveRestored(settings)
    return restored
  }

  const backUpToDrive = (replace = false) =>
    run('drive', async () => {
      const snapshot = library.getSnapshot()
      if (snapshot.length === 0) return 'Tu biblioteca está vacía: no hay nada que copiar.'
      const result = await runDriveBackup({ client: driveClient(), books: snapshot, settings, now: Date.now(), replace })
      if (result === 'failed') throw new DriveError(0)
      if (result === 'found') return FOUND_COPY
      return `Copia guardada en Google Drive: ${books(snapshot.length)}.`
    })

  const connectDrive = () =>
    run('drive', async () => {
      const email = await connectGoogleDrive()
      if (email === null) return null
      settings.setText(DRIVE_KEYS.account, email)
      const snapshot = library.getSnapshot()
      if (snapshot.length === 0) {
        // A new phone: the card offers what this account already saved.
        const found = await findForeignCopy(driveClient(), settings)
        return found === null ? `Google Drive conectado con ${email}.` : FOUND_COPY
      }
      const result = await runDriveBackup({ client: driveClient(), books: snapshot, settings, now: Date.now() })
      if (result === 'found') return FOUND_COPY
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
            {drive.foundAt !== null ? (
              <View style={cardStyles.buttons}>
                <Button label="Restaurarla" icon="cloud_download" onPress={restoreFromDrive} style={cardStyles.button} />
                <Button label="Reemplazarla" variant="outlined" icon="cloud_upload" onPress={() => setReplacing(true)} style={cardStyles.button} />
              </View>
            ) : (
              <View style={cardStyles.buttons}>
                <Button label="Copiar ahora" variant="tonal" icon="cloud_upload" onPress={() => backUpToDrive()} style={cardStyles.button} />
                <Button label="Restaurar" variant="outlined" icon="cloud_download" onPress={restoreFromDrive} style={cardStyles.button} />
              </View>
            )}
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

      <Section title="¿Vienes de Goodreads?" body="Trae tus estantes, puntuaciones y fechas de lectura." busy={false}>
        <Button label="Importar de Goodreads" variant="text" onPress={() => router.push('/goodreads-import')} style={cardStyles.alignStart} />
      </Section>

      {replacing ? (
        <ConfirmDialog
          title="¿Reemplazar la copia de Drive?"
          supporting={`La de este teléfono pasará a ser la actual. La otra se conserva mientras esté entre las ${DRIVE_VERSIONS} últimas. Si la restauras, sus libros se juntan con los de aquí.`}
          confirmLabel="Reemplazar"
          onConfirm={() => {
            setReplacing(false)
            void backUpToDrive(true)
          }}
          onDismiss={() => setReplacing(false)}
        />
      ) : null}
      {versions ? (
        <DialogFrame placement="sheet" onDismiss={() => setVersions(null)}>
          {(leave) => (
            <>
              <Text variant="headlineSmall" accessibilityRole="header">
                ¿Qué copia restauro?
              </Text>
              <Text variant="bodyMedium">Sus libros se juntan con los de este teléfono. No se borra ninguno.</Text>
              <View style={cardStyles.stack}>
                {versions.map((version) => (
                  <Button
                    key={version.id}
                    label={[formatDateTime(version.modifiedAt), version.books === null ? null : books(version.books)].filter(Boolean).join(' · ')}
                    variant="tonal"
                    onPress={() =>
                      leave(() => {
                        setVersions(null)
                        void run('drive', () => restoreVersion(version))
                      })
                    }
                  />
                ))}
              </View>
              <View style={dialogActions}>
                <Button label="Cancelar" variant="text" onPress={() => leave(() => setVersions(null))} />
              </View>
            </>
          )}
        </DialogFrame>
      ) : null}
      {shared !== null ? (
        <Dialog title="¿Guardaste la copia?" supporting="Así sabremos cuándo recordarte la próxima." onDismiss={() => setShared(null)}>
          {(leave) => (
            <View style={dialogActions}>
              <Button label="No" variant="text" onPress={() => leave(() => setShared(null))} />
              <Button
                label="Sí, guardada"
                variant="text"
                onPress={() =>
                  leave(() => {
                    backupTimes.markExported(shared)
                    setShared(null)
                  })
                }
              />
            </View>
          )}
        </Dialog>
      ) : null}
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
  const found = connected ? status.foundAt : null
  const failed = connected && found === null && status.lastError !== null
  const color = connected ? theme.onSurfaceVariant : theme.onPrimaryContainer
  return (
    <View style={[cardStyles.section, { backgroundColor: connected ? theme.surfaceContainerLow : theme.primaryContainer }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Icon
          name={failed || found !== null ? 'error' : connected ? 'check_circle' : 'cloud_off'}
          size={32}
          filled={connected && !failed && found === null}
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
              {found !== null
                ? `Hay una copia del ${formatDateTime(found)}`
                : failed
                ? 'La última copia no se pudo guardar. Se volverá a intentar.'
                : status.lastBackupAt
                  ? `Última copia: ${formatDateTime(status.lastBackupAt)}`
                  : 'Aún no hay ninguna copia'}
            </Text>
          ) : null}
        </View>
      </View>
      <Text variant="bodyMedium" color={color}>
        {found !== null
          ? 'Se hizo desde otro teléfono o antes de reinstalar Readium. Si la restauras, sus libros se juntan con los de aquí. Hasta que elijas, no se copia nada.'
          : connected
          ? [
              failed && status.lastBackupAt ? `Última copia guardada: ${formatDateTime(status.lastBackupAt)}.` : null,
              'Al salir de la app, si cambiaste algo, la copia se actualiza sola, como mucho cada media hora.',
              `Se guardan las de los últimos ${DRIVE_VERSIONS} días con cambios.`,
            ]
              .filter(Boolean)
              .join(' ')
          : 'Tus libros viven en este teléfono. Conecta Google Drive y se copiarán solos: si lo pierdes o cambias de móvil, los recuperas. Readium usa una carpeta privada y no ve el resto de tu Drive.'}
      </Text>
      <View style={cardStyles.action}>{busy ? <LoadingIndicator size={40} label="Procesando" /> : children}</View>
    </View>
  )
}
