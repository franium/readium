import type { Book } from '../library/book.ts'
import { LAST_BACKUP_KEY, type SettingsStore } from '../library/settings-store.ts'
import { personalData, serializeBackup, type Goals, type Personal } from './backup.ts'
import type { DriveClient } from './drive.ts'

/** Minimum time between automatic Drive uploads. */
export const DRIVE_BACKUP_INTERVAL = 30 * 60 * 1000

export const DRIVE_KEYS = {
  /** Email of the connected Google account; absent when Drive is not connected. */
  account: 'drive:account',
  lastBackupAt: 'drive:lastBackupAt',
  /** Fingerprint of the content last uploaded, to skip uploads when nothing changed. */
  fingerprint: 'drive:fingerprint',
  lastError: 'drive:lastError',
  /** Set once the copy on Drive was restored here: this phone may write over it from then on. */
  restored: 'drive:restored',
  /** When the copy found on Drive was made, while the reader has not said what to do with it. */
  foundAt: 'drive:foundAt',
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

export type DriveStatus = {
  account: string | null
  lastBackupAt: number | null
  lastError: string | null
  /** A copy made elsewhere waits on Drive: nothing is uploaded until the reader restores or replaces it. */
  foundAt: number | null
}

/** Whether the copy on Drive has nothing this phone lacks, as far as it knows: it was made or restored here. */
const ownsCopy = (settings: SettingsStore) =>
  settings.time(DRIVE_KEYS.lastBackupAt) !== null || settings.text(DRIVE_KEYS.restored) !== null

/** After restoring the copy on Drive, the next upload may replace it: the library here includes it. */
export function markDriveRestored(settings: SettingsStore): void {
  settings.setText(DRIVE_KEYS.restored, '1')
  settings.clear(DRIVE_KEYS.foundAt)
}

/** Looks for a copy made elsewhere before the first upload, and remembers it for the reader to decide. */
export async function findForeignCopy(client: Pick<DriveClient, 'find'>, settings: SettingsStore): Promise<number | null> {
  if (ownsCopy(settings)) return null
  const remote = await client.find()
  if (remote) settings.setTime(DRIVE_KEYS.foundAt, remote.modifiedAt)
  else settings.clear(DRIVE_KEYS.foundAt)
  return remote?.modifiedAt ?? null
}

export function driveStatus(settings: SettingsStore): DriveStatus {
  return {
    account: settings.text(DRIVE_KEYS.account),
    lastBackupAt: settings.time(DRIVE_KEYS.lastBackupAt),
    lastError: settings.text(DRIVE_KEYS.lastError),
    foundAt: settings.time(DRIVE_KEYS.foundAt),
  }
}

/** `found`: a copy made elsewhere is there, so nothing was uploaded. */
export type DriveBackupResult = 'saved' | 'found' | 'failed'

/**
 * Uploads the library to Drive and records the outcome. Never throws. The first upload of a phone
 * never replaces a copy made elsewhere, unless the reader asked to with `replace`.
 */
export async function runDriveBackup({
  client,
  books,
  settings,
  now,
  replace = false,
}: {
  client: Pick<DriveClient, 'upload' | 'find'>
  books: readonly Book[]
  settings: SettingsStore
  now: number
  replace?: boolean
}): Promise<DriveBackupResult> {
  const goals = settings.goals()
  const personal = personalData(settings)
  try {
    if (!replace && (await findForeignCopy(client, settings)) !== null) return 'found'
    // Replacing a copy made elsewhere keeps it among the earlier ones.
    await client.upload(serializeBackup(books, now, goals, personal), { books: books.length, now, apart: replace })
  } catch (error) {
    settings.setText(DRIVE_KEYS.lastError, error instanceof Error ? error.message : String(error))
    return 'failed'
  }
  settings.setTime(DRIVE_KEYS.lastBackupAt, now)
  settings.setText(DRIVE_KEYS.fingerprint, backupFingerprint(books, goals, personal))
  settings.setTime(LAST_BACKUP_KEY, now)
  settings.clear(DRIVE_KEYS.lastError)
  settings.clear(DRIVE_KEYS.foundAt)
  return 'saved'
}
