import type { LibraryStore } from '../library/library-store.ts'
import { seriesGroups, seriesId } from '../library/series.ts'
import type { SettingsStore } from '../library/settings-store.ts'
import type { SeriesNames } from '../search/series-name.ts'

/** Someone may add the name later: an answer without one is asked again after this long. */
const STALE_MS = 90 * 24 * 60 * 60 * 1000

/** `kept` is a name the reader chose by hand: it is never changed again. */
type Answer = { at: number; names: SeriesNames | null; kept?: true }

const SERIES_NAME_PREFIX = 'series:name:'
const answerKey = (seriesKey: string) => `${SERIES_NAME_PREFIX}${seriesKey}`

/** The series the reader named by hand, by their Open Library key. */
export function keptSeriesNames(settings: Pick<SettingsStore, 'keysWithPrefix' | 'text'>): string[] {
  return settings.keysWithPrefix(SERIES_NAME_PREFIX).filter((key) => {
    const text = settings.text(answerKey(key))
    return text !== null && (JSON.parse(text) as Answer).kept === true
  })
}

/** Remembers that the reader named a series, whatever the name. */
export function keepSeriesName(settings: Pick<SettingsStore, 'setText'>, seriesKey: string) {
  settings.setText(answerKey(seriesKey), JSON.stringify({ at: 0, names: null, kept: true } satisfies Answer))
}

type Options = {
  fetchNames: (seriesKey: string) => Promise<SeriesNames | null>
  now?: () => number
  delayMs?: number
  active?: () => boolean
}

/**
 * Gives the series their Spanish name, one at a time, only while they have the one Open Library
 * gave them. Each is looked up once and remembered. Stops at the first failure, until the next run.
 */
export async function translateSeries(
  library: Pick<LibraryStore, 'getSnapshot' | 'translateSeries'>,
  settings: Pick<SettingsStore, 'text' | 'setText'>,
  { fetchNames, now = Date.now, delayMs = 1500, active = () => true }: Options,
): Promise<void> {
  for (const { key } of seriesGroups(library.getSnapshot())) {
    if (!key) continue
    if (!active()) return
    const stored = settings.text(answerKey(key))
    let answer = stored ? (JSON.parse(stored) as Answer) : null
    if (answer?.kept) continue
    if (!answer || (!answer.names?.spanish && now() - answer.at > STALE_MS)) {
      try {
        answer = { at: now(), names: await fetchNames(key) }
      } catch {
        return
      }
      settings.setText(answerKey(key), JSON.stringify(answer))
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
    const { original, spanish } = answer.names ?? {}
    if (original && spanish && seriesId(original) !== seriesId(spanish)) library.translateSeries(key, original, spanish)
  }
}
