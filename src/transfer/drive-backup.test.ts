import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Book } from '../library/book.ts'
import { createCollections } from '../library/collections.ts'
import { createSettingsStore, LAST_BACKUP_KEY } from '../library/settings-store.ts'
import { parseBackup } from './backup.ts'
import {
  backupFingerprint,
  DRIVE_BACKUP_INTERVAL,
  DRIVE_KEYS,
  driveBackupDue,
  driveStatus,
  markDriveRestored,
  runDriveBackup,
} from './drive-backup.ts'

const HOUR = 60 * 60 * 1000

const book = (id: string, rating: number | null = null): Book =>
  ({ id, title: id, authors: [], shelf: 'read', rating }) as unknown as Book

function memorySettings() {
  const rows = new Map<string, string>()
  return createSettingsStore({
    loadAll: async () => Object.fromEntries(rows),
    set: async (key, value) => {
      rows.set(key, value)
    },
    remove: async (key) => {
      rows.delete(key)
    },
  })
}

describe('backupFingerprint', () => {
  it('changes when a book or a goal changes, and only then', () => {
    const base = backupFingerprint([book('a', 3)], { '2026': 10 })
    assert.equal(backupFingerprint([book('a', 3)], { '2026': 10 }), base)
    assert.notEqual(backupFingerprint([book('a', 4)], { '2026': 10 }), base)
    assert.notEqual(backupFingerprint([book('a', 3)], { '2026': 11 }), base)
    assert.equal(backupFingerprint([book('a', 3)], { '2026': 10 }, {}), base)
    assert.notEqual(backupFingerprint([book('a', 3)], { '2026': 10 }, { profile: { name: 'Ana' } }), base)
  })
})

describe('driveBackupDue', () => {
  const now = 100 * HOUR
  it('is due for a library that was never backed up to Drive', () => {
    assert.equal(driveBackupDue({ now, bookCount: 3, fingerprint: 'x', lastAt: null, lastFingerprint: null }), true)
  })

  it('never uploads an empty library', () => {
    assert.equal(driveBackupDue({ now, bookCount: 0, fingerprint: 'x', lastAt: null, lastFingerprint: null }), false)
  })

  it('skips when nothing changed since the last Drive backup', () => {
    assert.equal(driveBackupDue({ now, bookCount: 3, fingerprint: 'x', lastAt: 0, lastFingerprint: 'x' }), false)
  })

  it('waits the minimum interval between automatic uploads', () => {
    const lastAt = now - DRIVE_BACKUP_INTERVAL + 1
    assert.equal(driveBackupDue({ now, bookCount: 3, fingerprint: 'y', lastAt, lastFingerprint: 'x' }), false)
    assert.equal(
      driveBackupDue({ now, bookCount: 3, fingerprint: 'y', lastAt: now - DRIVE_BACKUP_INTERVAL, lastFingerprint: 'x' }),
      true,
    )
  })
})

describe('runDriveBackup', () => {
  it('uploads the backup and records it as an export', async () => {
    const settings = memorySettings()
    settings.setText(DRIVE_KEYS.lastError, 'old failure')
    const uploads: string[] = []
    const ok = await runDriveBackup({
      client: { find: async () => null, upload: async (text) => (uploads.push(text), { modifiedAt: 7 }) },
      books: [book('a', 5)],
      settings,
      now: 42,
    })
    assert.equal(ok, 'saved')
    assert.equal(uploads.length, 1)
    const uploaded = JSON.parse(uploads[0] ?? '{}') as { format: string; books: { id: string }[] }
    assert.equal(uploaded.books[0]?.id, 'a')
    assert.equal(settings.time(DRIVE_KEYS.lastBackupAt), 42)
    assert.equal(settings.time(LAST_BACKUP_KEY), 42)
    assert.equal(settings.text(DRIVE_KEYS.fingerprint), backupFingerprint([book('a', 5)], {}))
    assert.equal(settings.text(DRIVE_KEYS.lastError), null)
    assert.deepEqual(driveStatus(settings), { account: null, lastBackupAt: 42, lastError: null, foundAt: null })
  })

  it('includes the collections and the profile', async () => {
    const settings = memorySettings()
    settings.setReaderName('Ana')
    settings.setReaderPhoto('aGVsbG8=')
    const { id } = createCollections(settings).create('Verano', ['a'])
    const uploads: string[] = []
    await runDriveBackup({
      client: { find: async () => null, upload: async (text) => (uploads.push(text), { modifiedAt: 7 }) },
      books: [],
      settings,
      now: 42,
    })
    const uploaded = parseBackup(uploads[0] ?? '')
    assert.deepEqual(uploaded.profile, { name: 'Ana', photo: 'aGVsbG8=' })
    assert.deepEqual(uploaded.collections?.map((c) => [c.id, c.bookIds]), [[id, ['a']]])
  })

  it('keeps the previous state and records the error when the upload fails', async () => {
    const settings = memorySettings()
    settings.setTime(DRIVE_KEYS.lastBackupAt, 10)
    const ok = await runDriveBackup({
      client: {
        find: async () => null,
        upload: async () => {
          throw new Error('offline')
        },
      },
      books: [book('a')],
      settings,
      now: 42,
    })
    assert.equal(ok, 'failed')
    assert.equal(settings.time(DRIVE_KEYS.lastBackupAt), 10)
    assert.equal(settings.time(LAST_BACKUP_KEY), null)
    assert.equal(settings.text(DRIVE_KEYS.lastError), 'offline')
  })
})

describe('a copy made elsewhere', () => {
  const drive = () => {
    const uploads: string[] = []
    return { uploads, find: async () => ({ id: 'f', modifiedAt: 7, books: null }), upload: async (text: string) => (uploads.push(text), { modifiedAt: 9 }) }
  }

  it('is not replaced by the first upload of a phone, and waits for the reader', async () => {
    const settings = memorySettings()
    const client = drive()
    assert.equal(await runDriveBackup({ client, books: [book('a')], settings, now: 42 }), 'found')
    assert.equal(client.uploads.length, 0)
    assert.deepEqual([driveStatus(settings).foundAt, driveStatus(settings).lastBackupAt], [7, null])
  })

  it('is replaced once restored here, or when the reader says so', async () => {
    const restored = memorySettings()
    const client = drive()
    await runDriveBackup({ client, books: [book('a')], settings: restored, now: 42 })
    markDriveRestored(restored)
    assert.equal(driveStatus(restored).foundAt, null)
    assert.equal(await runDriveBackup({ client, books: [book('a')], settings: restored, now: 43 }), 'saved')

    const replaced = memorySettings()
    await runDriveBackup({ client, books: [book('a')], settings: replaced, now: 42 })
    assert.equal(await runDriveBackup({ client, books: [book('a')], settings: replaced, now: 43, replace: true }), 'saved')
    assert.equal(driveStatus(replaced).foundAt, null)
    // From then on the copy is its own.
    assert.equal(await runDriveBackup({ client, books: [book('b')], settings: replaced, now: 44 }), 'saved')
  })

  it('does not stop a phone that already backed up there', async () => {
    const settings = memorySettings()
    settings.setTime(DRIVE_KEYS.lastBackupAt, 10)
    assert.equal(await runDriveBackup({ client: drive(), books: [book('a')], settings, now: 42 }), 'saved')
  })
})
