import { normalizeKey } from './book.ts'
import { bareTitle, seriesFromTitle, titleParts, type CatalogFacts, type SeriesGroup, seriesId } from './series.ts'
import type { LibraryStore } from './library-store.ts'
import type { SettingsStore } from './settings-store.ts'

/**
 * English catalogues count a saga from its first novel and squeeze the story books that came before it
 * into 0.5 and 0.75; Spanish editions count every book from 1. A numbering pairs both: [catalogue's, ours].
 * Books and pages use ours; it is turned into the catalogue's only to ask it.
 */
export type Numbering = [catalogue: number, own: number][]

/** A volume as a catalogue lists it. */
export type CatalogueVolume = { position: number; year: number | null; pages: number | null; titles: readonly string[]; isbns: readonly string[] }

/** What the reader has of the series: each volume's place, and the ISBN and title to find it by. */
export type OwnedVolume = { position: number | null; isbn: string | null; title: string; authors: string[] }

/** Shorter than this, what comes before the first volume is a loose story, not a book. */
const BOOK_PAGES = 150

const isBefore = (position: number) => position > 0 && position < 1

/**
 * The numbering from 1 of a series with whole books before its first volume; null for the rest, which stay as
 * they are. Only books published before that volume, or the same year, push it down: a prequel written later goes after the
 * last one. A volume 0 (The Hobbit) is left alone, and so is what does not say its year or its pages.
 */
export function numberingFromOne(volumes: readonly CatalogueVolume[]): Numbering | null {
  const start = volumes.find((v) => v.position === 1)?.year ?? null
  if (start === null) return null
  const before = volumes.flatMap((v) => (isBefore(v.position) && v.year !== null && (v.pages ?? 0) >= BOOK_PAGES ? [{ position: v.position, year: v.year }] : []))
  const leading = before.filter((v) => v.year <= start).sort((a, b) => a.position - b.position)
  if (leading.length === 0) return null
  const later = before.filter((v) => v.year > start).sort((a, b) => a.year - b.year || a.position - b.position)
  const whole = [...new Set(volumes.map((v) => v.position))].filter((p) => Number.isInteger(p) && p >= 1).sort((a, b) => a - b)
  const last = (whole.at(-1) ?? 0) + leading.length
  return [
    ...leading.map((v, index): [number, number] => [v.position, index + 1]),
    ...whole.map((p): [number, number] => [p, p + leading.length]),
    ...later.map((v, index): [number, number] => [v.position, last + index + 1]),
  ]
}

/** How far the first volume moved. */
const shiftOf = (numbering: Numbering) => (numbering.find(([catalogue]) => catalogue === 1)?.[1] ?? 1) - 1

/** The reader's number for a catalogue's; a story in between (1.5) moves with its volume. */
export function ownPlace(numbering: Numbering | null, position: number): number {
  if (!numbering) return position
  return numbering.find(([catalogue]) => catalogue === position)?.[1] ?? (position >= 1 ? position + shiftOf(numbering) : position)
}

/** The catalogue's number for the reader's. */
export function cataloguePlace(numbering: Numbering | null, position: number): number {
  if (!numbering) return position
  const shift = shiftOf(numbering)
  return numbering.find(([, own]) => own === position)?.[0] ?? (position >= 1 + shift ? position - shift : position)
}

const titleKeys = (title: string) => [bareTitle(title), ...titleParts(title).own].map(normalizeKey).filter(Boolean)

/** The volume a book is, by its ISBN or its title. */
function volumeOf(book: OwnedVolume, volumes: readonly CatalogueVolume[]): CatalogueVolume | undefined {
  const byIsbn = book.isbn === null ? undefined : volumes.find((v) => v.isbns.includes(book.isbn as string))
  const keys = titleKeys(book.title)
  return byIsbn ?? volumes.find((v) => v.titles.some((title) => titleKeys(title).some((key) => keys.includes(key))))
}

/**
 * The places of the reader's books once the series counts from 1, in the same order; null when it is not
 * certain that they carry the catalogue's numbers. It is when one of them has a 0.5, or when every one is recognised. A
 * number the reader chose, or that the title says ("Geralt de Rivia 3"), stays.
 */
export function renumbered(owned: readonly OwnedVolume[], volumes: readonly CatalogueVolume[], numbering: Numbering): (number | null)[] | null {
  const known = owned.map((book) => volumeOf(book, volumes))
  const squeezed = owned.some(({ position }) => position !== null && isBefore(position) && numbering.some(([catalogue]) => catalogue === position))
  if (!squeezed && !owned.every(({ position }, index) => position === null || known[index])) return null
  return owned.map((book, index) => {
    const { position } = book
    if (position === null || seriesFromTitle(book.title)?.position === position) return position
    const volume = known[index]
    return volume && volume.position !== position ? position : ownPlace(numbering, position)
  })
}

/** The numbering to use with a listing, and where the reader's books go with it. `stored` is one already in use: its books stay put. */
export function numberSeries(
  owned: readonly OwnedVolume[],
  volumes: readonly CatalogueVolume[],
  stored: Numbering | null,
): { numbering: Numbering | null; places: (number | null)[] } {
  const asTheyAre = owned.map((book) => book.position)
  if (stored) return { numbering: stored, places: asTheyAre }
  const numbering = numberingFromOne(volumes)
  const places = numbering && renumbered(owned, volumes, numbering)
  return places ? { numbering, places } : { numbering: null, places: asTheyAre }
}

type GroupRef = Pick<SeriesGroup, 'id' | 'key'>
const PREFIX = 'series:from-one:'

/** The numbering a series is counted with; null while it is the catalogue's own. */
export function storedNumbering(settings: Pick<SettingsStore, 'text'>, { id, key }: GroupRef): Numbering | null {
  const text = (key && settings.text(PREFIX + key)) || settings.text(PREFIX + id)
  return text ? (JSON.parse(text) as Numbering) : null
}

/** Counts a series from 1 from now on: moves its books and forgets what was remembered by the old numbers. */
export function adoptNumbering(
  library: Pick<LibraryStore, 'renumber'>,
  settings: Pick<SettingsStore, 'setText' | 'clear' | 'keysWithPrefix'>,
  group: GroupRef,
  numbering: Numbering,
  moves: readonly { id: string; from: number | null; to: number | null }[],
): void {
  settings.setText(PREFIX + (group.key ?? group.id), JSON.stringify(numbering))
  for (const prefix of [`series:hidden:${group.id}:`, ...(group.key ? [`series:next:${group.key}:`] : [])]) {
    for (const rest of settings.keysWithPrefix(prefix)) settings.clear(prefix + rest)
  }
  library.renumber(moves)
}

/** What a catalogue says of a book, with the number its series is counted with here. */
export function numberedFacts(settings: Pick<SettingsStore, 'text'>, facts: CatalogFacts): CatalogFacts {
  const { series } = facts
  if (!series || series.position === null) return facts
  const numbering = storedNumbering(settings, { id: seriesId(series.name), key: series.key })
  return numbering ? { ...facts, series: { ...series, position: ownPlace(numbering, series.position) } } : facts
}
