import * as SQLite from 'expo-sqlite'
import type { Book } from './book'
import type { LibraryPort } from './library-store'

const DATABASE_NAME = 'readium.db'
const SCHEMA_VERSION = 1

type Row = { data: string }

/** SQLite adapter: one row per book, full record as JSON, shelf and updated_at as columns for future queries. */
export async function openSqliteLibrary(): Promise<LibraryPort> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME)
  await migrate(db)

  return {
    async loadAll() {
      const rows = await db.getAllAsync<Row>('SELECT data FROM books')
      return rows.map((row) => JSON.parse(row.data) as Book)
    },
    async save(book) {
      await db.runAsync(
        'INSERT OR REPLACE INTO books (id, shelf, updated_at, data) VALUES (?, ?, ?, ?)',
        book.id,
        book.shelf,
        book.updatedAt,
        JSON.stringify(book),
      )
    },
    async saveMany(books) {
      await db.withTransactionAsync(async () => {
        for (const book of books) {
          await db.runAsync(
            'INSERT OR REPLACE INTO books (id, shelf, updated_at, data) VALUES (?, ?, ?, ?)',
            book.id,
            book.shelf,
            book.updatedAt,
            JSON.stringify(book),
          )
        }
      })
    },
    async remove(id) {
      await db.runAsync('DELETE FROM books WHERE id = ?', id)
    },
  }
}

async function migrate(db: SQLite.SQLiteDatabase) {
  const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
  const version = result?.user_version ?? 0
  if (version >= SCHEMA_VERSION) return
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY NOT NULL,
      shelf TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS books_shelf ON books (shelf, updated_at);
    PRAGMA user_version = ${SCHEMA_VERSION};
  `)
}
