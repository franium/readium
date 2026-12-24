import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useLibrary, useSettings } from '@/library/LibraryProvider'
import { personalData } from './backup'
import { createDriveClient } from './drive'
import { backupFingerprint, DRIVE_KEYS, driveBackupDue, runDriveBackup } from './drive-backup'
import { googleDriveAuth } from './google-drive-auth'

/**
 * Uploads the library to Google Drive when the app goes to the background, if Drive is
 * connected and something changed since the last copy. Renders nothing.
 */
export function DriveAutoBackup() {
  const library = useLibrary()
  const settings = useSettings()
  const running = useRef(false)

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'background' || running.current) return
      if (!settings.text(DRIVE_KEYS.account)) return
      // A copy made elsewhere waits for the reader to restore or replace it.
      if (settings.time(DRIVE_KEYS.foundAt) !== null) return
      const books = library.getSnapshot()
      const now = Date.now()
      const due = driveBackupDue({
        now,
        bookCount: books.length,
        fingerprint: backupFingerprint(books, settings.goals(), personalData(settings)),
        lastAt: settings.time(DRIVE_KEYS.lastBackupAt),
        lastFingerprint: settings.text(DRIVE_KEYS.fingerprint),
      })
      if (!due) return
      running.current = true
      void runDriveBackup({ client: createDriveClient(googleDriveAuth), books, settings, now }).finally(() => {
        running.current = false
      })
    })
    return () => subscription.remove()
  }, [library, settings])

  return null
}
