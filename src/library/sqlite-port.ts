import * as SQLite from 'expo-sqlite'
import type { Book } from './book'
import { createTurns } from './in-turn'
import type { LibraryPort } from './library-store'
import type { SettingsPort } from './settings-store'

const DATABASE_NAME = 'readium.db'
const SCHEMA_VERSION = 2

type Row = { data: string }

const UPSERT_BOOK = 'INSERT OR REPLACE INTO books (id, shelf, updated_at, data) VALUES (?, ?, ?, ?)'

/** SQLite adapters: one row per book (full record as JSON) and a key/value settings table. */
export async function openSqliteStorage(): Promise<{ library: LibraryPort; settings: SettingsPort }> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME)
  await migrate(db)
  // Both ports write through the same connection, so their writes take turns.
  const inTurn = createTurns()

  const library: LibraryPort = {
    async loadAll() {
      const rows = await db.getAllAsync<Row>('SELECT data FROM books')
      return rows.map((row) => JSON.parse(row.data) as Book)
    },
    async save(book) {
      await inTurn(() => db.runAsync(UPSERT_BOOK, book.id, book.shelf, book.updatedAt, JSON.stringify(book)))
    },
    async saveMany(books) {
      await inTurn(() =>
        db.withTransactionAsync(async () => {
          for (const book of books) {
            await db.runAsync(UPSERT_BOOK, book.id, book.shelf, book.updatedAt, JSON.stringify(book))
          }
        }),
      )
    },
    async remove(id) {
      await inTurn(() => db.runAsync('DELETE FROM books WHERE id = ?', id))
    },
  }

  const settings: SettingsPort = {
    async loadAll() {
      const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings')
      return Object.fromEntries(rows.map((row) => [row.key, row.value]))
    },
    async set(key, value) {
      await inTurn(() => db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value))
    },
    async remove(key) {
      await inTurn(() => db.runAsync('DELETE FROM settings WHERE key = ?', key))
    },
  }

  return { library, settings }
}

/** Additive, step-by-step migrations: each step only runs on databases older than it. */
async function migrate(db: SQLite.SQLiteDatabase) {
  const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
  const version = result?.user_version ?? 0
  if (version >= SCHEMA_VERSION) return
  if (version < 1) {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS books (
        id TEXT PRIMARY KEY NOT NULL,
        shelf TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS books_shelf ON books (shelf, updated_at);
    `)
  }
  if (version < 2) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `)
  }
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`)
}
