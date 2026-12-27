import * as SQLite from 'expo-sqlite'
import type { RatingStore, StoredRating } from './community-rating'

const DATABASE_NAME = 'ratings.db'
/** Room for a whole library; past it, the least recent are dropped first. */
const MAX_RATINGS = 5000

async function open(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME)
  await db.execAsync('CREATE TABLE IF NOT EXISTS ratings (key TEXT PRIMARY KEY NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL)')
  return db
}

let opening: Promise<SQLite.SQLiteDatabase> | null = null

function database(): Promise<SQLite.SQLiteDatabase> {
  opening ??= open().catch((error: unknown) => {
    opening = null
    throw error
  })
  return opening
}

/** Ratings kept between sessions, in a file apart from the library: they can be asked for again, and are in no backup. */
export const ratingStore: RatingStore = {
  async read(key) {
    const db = await database()
    const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM ratings WHERE key = ?', key)
    return row ? (JSON.parse(row.data) as StoredRating) : null
  },
  async write(key, stored) {
    const db = await database()
    await db.runAsync('INSERT OR REPLACE INTO ratings (key, at, data) VALUES (?, ?, ?)', key, stored.at, JSON.stringify(stored))
    await db.runAsync('DELETE FROM ratings WHERE key NOT IN (SELECT key FROM ratings ORDER BY at DESC LIMIT ?)', MAX_RATINGS)
  },
}
