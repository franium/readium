import { createLibraryStore, type LibraryStore } from '@/library/library-store'
import { createSettingsStore, type SettingsStore } from '@/library/settings-store'
import { openSqliteStorage } from '@/library/sqlite-port'
import { backupFileName, personalData, serializeBackup } from './backup'
import { shareTextFile } from './files'

type Stores = { store: LibraryStore; settings: SettingsStore }

/** The library as the phone keeps it, when the app could not get to load it. */
async function storedLibrary(): Promise<Stores> {
  const ports = await openSqliteStorage()
  const stores = { store: createLibraryStore(ports.library), settings: createSettingsStore(ports.settings) }
  await Promise.all([stores.store.load(), stores.settings.load()])
  return stores
}

/** Shares a copy of the library from the error screen, whatever is broken around it. */
export async function exportRescueCopy(loaded: Stores | null): Promise<void> {
  const { store, settings } = loaded ?? (await storedLibrary())
  const now = Date.now()
  await shareTextFile(backupFileName(now), serializeBackup(store.getSnapshot(), now, settings.goals(), personalData(settings)), 'application/json', 'Guardar copia de Readium')
}
