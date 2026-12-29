import type { Book } from './book.ts'
import { seriesGroups, seriesId, seriesStage, type SeriesGroup } from './series.ts'

/** Sagas are looked at again after this long: new volumes come out in months, not days. */
export const NEWS_EVERY_MS = 7 * 24 * 60 * 60 * 1000
/** A notice stays on Inicio for this long unless the reader closes it. */
export const NEWS_KEPT_MS = 60 * 24 * 60 * 60 * 1000
export const NEWS_KEY = 'saga:news'
export const latestKey = (seriesKey: string) => `saga:latest:${seriesKey}`

/** The last volume known of a saga, and when it was looked at. */
export type Latest = { last: number; at: number }
export type SagaNews = { seriesKey: string; group: string; name: string; position: number; title: string; at: number }

/** The sagas worth watching: those begun, read up to date or with several volumes saved, with a catalogue key to ask by. */
export function watchedSagas(books: readonly Book[]): (SeriesGroup & { key: string })[] {
  return seriesGroups(books).flatMap((group) =>
    group.key && (group.books.length > 1 || seriesStage(group) !== 'waiting') ? [{ ...group, key: group.key }] : [],
  )
}

/**
 * The volumes that appeared since the last look: past the last one known and not in the library.
 * The first look only learns where the saga stands, so a saga half collected does not flood Inicio.
 */
export function newVolumes(
  latest: Latest | null,
  catalogue: ReadonlyMap<number, string>,
  owned: readonly number[],
): { position: number; title: string }[] {
  if (!latest) return []
  return [...catalogue]
    .filter(([position]) => position > latest.last && !owned.includes(position))
    .sort(([a], [b]) => a - b)
    .map(([position, title]) => ({ position, title }))
}

export const lastVolume = (catalogue: ReadonlyMap<number, string>, owned: readonly number[]): number =>
  Math.max(0, ...catalogue.keys(), ...owned)

/** Notices still worth showing: recent, of sagas the reader still has, and not of a volume now here. */
export function currentNews(news: readonly SagaNews[], books: readonly Book[], now: number): SagaNews[] {
  return news.flatMap((n) => {
    const own = books.flatMap((b) => (b.series?.key === n.seriesKey ? [b.series] : []))
    const [series] = own
    if (!series || now - n.at >= NEWS_KEPT_MS || own.some((s) => s.position === n.position)) return []
    // The series may have been renamed or translated since, and its name is the address of its page.
    return [{ ...n, name: series.name, group: seriesId(series.name) }]
  })
}

export function parseNews(text: string | null): SagaNews[] {
  try {
    const value: unknown = text ? JSON.parse(text) : []
    return Array.isArray(value) ? (value as SagaNews[]) : []
  } catch {
    return []
  }
}
