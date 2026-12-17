import type { Book } from '../library/book.ts'
import { LAST_BACKUP_KEY, type SettingsStore } from '../library/settings-store.ts'
import { personalData, serializeBackup, type Goals, type Personal } from './backup.ts'
import type { DriveClient } from './drive.ts'

/** Minimum time between automatic Drive uploads. */
export const DRIVE_BACKUP_INTERVAL = 6 * 60 * 60 * 1000

export const DRIVE_KEYS = {
  /** Email of the connected Google account; absent when Drive is not connected. */
  account: 'drive:account',
  lastBackupAt: 'drive:lastBackupAt',
  /** Fingerprint of the content last uploaded, to skip uploads when nothing changed. */
  fingerprint: 'drive:fingerprint',
  lastError: 'drive:lastError',
} as const

/** A cheap content hash (FNV-1a, 32 bit) of what a backup would contain. */
export function backupFingerprint(books: readonly Book[], goals: Goals, personal: Personal = {}): string {
  const text = JSON.stringify({ books, goals, ...personal })
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return `${text.length.toString(36)}-${(hash >>> 0).toString(36)}`
}

/** Whether an automatic upload should run now. */
export function driveBackupDue({
  now,
  bookCount,
  fingerprint,
  lastAt,
  lastFingerprint,
}: {
  now: number
  bookCount: number
  fingerprint: string
  lastAt: number | null
  lastFingerprint: string | null
}): boolean {
  if (bookCount === 0) return false
  if (fingerprint === lastFingerprint) return false
  return lastAt === null || now - lastAt >= DRIVE_BACKUP_INTERVAL
}

export type DriveStatus = { account: string | null; lastBackupAt: number | null; lastError: string | null }

export function driveStatus(settings: SettingsStore): DriveStatus {
  return {
    account: settings.text(DRIVE_KEYS.account),
    lastBackupAt: settings.time(DRIVE_KEYS.lastBackupAt),
    lastError: settings.text(DRIVE_KEYS.lastError),
  }
}

/** Uploads the library to Drive and records the outcome. Never throws; resolves whether it worked. */
export async function runDriveBackup({
  client,
  books,
  settings,
  now,
}: {
  client: Pick<DriveClient, 'upload'>
  books: readonly Book[]
  settings: SettingsStore
  now: number
}): Promise<boolean> {
  const goals = settings.goals()
  const personal = personalData(settings)
  try {
    await client.upload(serializeBackup(books, now, goals, personal))
  } catch (error) {
    settings.setText(DRIVE_KEYS.lastError, error instanceof Error ? error.message : String(error))
    return false
  }
  settings.setTime(DRIVE_KEYS.lastBackupAt, now)
  settings.setText(DRIVE_KEYS.fingerprint, backupFingerprint(books, goals, personal))
  settings.setTime(LAST_BACKUP_KEY, now)
  settings.clear(DRIVE_KEYS.lastError)
  return true
}
