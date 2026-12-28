import { normalizeKey, type Book } from './book.ts'
import { seriesId } from './series.ts'

/** Cards of a book: who, where and what the reader wants to remember, with loose notes on each one. */

export const CARD_SHAPES = ['circle', 'arch', 'cookie', 'clover'] as const
export type CardShape = (typeof CARD_SHAPES)[number]

/** A kind of card. `tiles` shows its cards as large tiles in a colour of their own. */
export type CardKind = { id: string; name: string; shape: CardShape; tiles?: true }
/** Where the book first speaks of something. */
export type FirstMention = { unit: 'page' | 'chapter'; number: number }
export type Card = { id: string; kind: string; name: string; color?: string; first?: FirstMention }
/** `card` is null while the note belongs to none. `page` is kept but, for now, neither asked for nor shown. */
export type CardNote = { id: string; text: string; page: number | null; card: string | null }

/** `kinds` has those made by the reader, with cards or without, and the default ones they changed; every book has the default ones. */
export type BookCards = { kinds: CardKind[]; cards: Card[]; notes: CardNote[] }

export const NO_CARDS: BookCards = { kinds: [], cards: [], notes: [] }

export const DEFAULT_KINDS: readonly CardKind[] = [
  { id: 'person', name: 'Personajes', shape: 'circle' },
  { id: 'place', name: 'Lugares', shape: 'arch' },
  { id: 'event', name: 'Sucesos', shape: 'clover' },
  { id: 'idea', name: 'Ideas', shape: 'cookie' },
]

export const CARD_NAME_MAX = 60
export const KIND_NAME_MAX = 24
export const CARD_NOTE_MAX = 1000

export const CARD_COLORS: readonly { name: string; value: string }[] = [
  { name: 'Rojo', value: '#E5483A' },
  { name: 'Naranja', value: '#E8833A' },
  { name: 'Dorado', value: '#E3B32B' },
  { name: 'Verde', value: '#4E9F62' },
  { name: 'Azul', value: '#4C82D9' },
  { name: 'Violeta', value: '#9467CF' },
  { name: 'Rosa', value: '#DB7197' },
  { name: 'Cobre', value: '#B4693A' },
  { name: 'Marrón', value: '#80604A' },
  { name: 'Gris', value: '#8E949C' },
  { name: 'Plata', value: '#C3C7CC' },
  { name: 'Negro', value: '#4A4C50' },
]

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

/** The book and the others of its series: they share their kinds. */
function sharing(book: Book, books: readonly Book[]): Book[] {
  const group = book.series ? seriesId(book.series.name) : null
  return [book, ...(group === null ? [] : books.filter((b) => b.id !== book.id && b.series && seriesId(b.series.name) === group))]
}

/** The books of the series that have a kind (all of them, a default one), and whether any has cards of it. */
export function kindUse(book: Book, books: readonly Book[], id: string): { books: Book[]; used: boolean } {
  const having = sharing(book, books).filter((b) => isDefaultKind(id) || b.cards?.kinds.some((kind) => kind.id === id))
  return { books: having, used: having.some((b) => b.cards?.cards.some((card) => card.kind === id)) }
}

/** The default kinds, as the reader left them. */
const defaultKinds = (own: readonly CardKind[]) => DEFAULT_KINDS.map((kind) => own.find(({ id }) => id === kind.id) ?? kind)

/** The default kinds, without those whose name a kind of the reader already has. */
const offeredDefaults = (own: readonly CardKind[]) =>
  defaultKinds(own).filter(({ id, name }) => !own.some((kind) => !isDefaultKind(kind.id) && normalizeKey(kind.name) === normalizeKey(name)))

/** The kinds a new card of the book can have: its own, then those of the other books of its series. */
export function kindsFor(book: Book, books: readonly Book[]): CardKind[] {
  const kinds: CardKind[] = []
  const own = sharing(book, books).flatMap((b) => b.cards?.kinds ?? [])
  // One with cards in this book is always there, even if another of the series has its name.
  const used = new Set(book.cards?.cards.map((card) => card.kind))
  for (const kind of [...offeredDefaults(own), ...own, ...defaultKinds(own).filter(({ id }) => used.has(id))]) {
    if (kinds.some((k) => k.id === kind.id)) continue
    if (used.has(kind.id) || !kinds.some((k) => normalizeKey(k.name) === normalizeKey(kind.name))) kinds.push(kind)
  }
  return kinds
}

export function kindOf(cards: BookCards, card: Card): CardKind {
  return [...cards.kinds, ...DEFAULT_KINDS].find(({ id }) => id === card.kind) ?? (DEFAULT_KINDS[0] as CardKind)
}

const ONE: Record<string, string> = { person: 'Personaje', place: 'Lugar', event: 'Suceso', idea: 'Idea' }

/** The kind of a single card: “Personaje”. A name the reader gave stays as it is. */
export function kindLabel(kind: CardKind): string {
  const untouched = DEFAULT_KINDS.some(({ id, name }) => id === kind.id && name === kind.name)
  return (untouched ? ONE[kind.id] : undefined) ?? kind.name
}

/** The cards by kind, those of the reader first; kinds without cards are left out. */
export function cardGroups(cards: BookCards): { kind: CardKind; cards: Card[] }[] {
  return [...cards.kinds.filter(({ id }) => !isDefaultKind(id)), ...defaultKinds(cards.kinds)]
    .map((kind) => ({ kind, cards: cards.cards.filter((card) => kindOf(cards, card).id === kind.id) }))
    .filter((group) => group.cards.length > 0)
}

export const notesOf = (cards: BookCards, card: string | null) => cards.notes.filter((note) => note.card === card)

const WORD = /[\p{L}\p{N}]/u

/** The text cut at its mentions: `@Name` of a card of the book, the longest name that fits. */
export function mentionParts(text: string, cards: readonly Card[]): { text: string; card?: Card }[] {
  const byLength = [...cards].sort((a, b) => b.name.length - a.name.length)
  const parts: { text: string; card?: Card }[] = []
  let plain = ''
  for (let i = 0; i < text.length; ) {
    const card =
      text[i] === '@'
        ? byLength.find(({ name }) => {
            const end = i + 1 + name.length
            return collator.compare(text.slice(i + 1, end), name) === 0 && !WORD.test(text[end] ?? '')
          })
        : undefined
    if (!card) {
      plain += text[i]
      i += 1
      continue
    }
    if (plain !== '') parts.push({ text: plain })
    plain = ''
    parts.push({ text: text.slice(i, i + 1 + card.name.length), card })
    i += 1 + card.name.length
  }
  if (plain !== '') parts.push({ text: plain })
  return parts
}

/** A piece of a note that does not break: a word, or a mention with its chip. `space` when a gap follows it. */
export type NoteToken = { text: string; card?: Card; space: boolean } | 'line'

/** A note as pieces to lay out one after another, cut near `limit` characters. */
export function noteTokens(text: string, cards: readonly Card[], limit = Infinity): NoteToken[] {
  const tokens: NoteToken[] = []
  let used = 0
  for (const part of mentionParts(text, cards)) {
    for (const piece of part.card ? [part.text] : part.text.split(/(\s+)/)) {
      if (piece === '') continue
      const last = tokens.at(-1)
      if (!part.card && piece.trim() === '') {
        if (piece.includes('\n')) tokens.push('line')
        else if (last && last !== 'line') last.space = true
        continue
      }
      if (used + piece.length > limit && used > 0) {
        // On the last word, so that it never falls alone on a line; a mention keeps its name whole.
        if (last && last !== 'line' && !last.card) tokens[tokens.length - 1] = { text: `${last.text}…`, space: false }
        else tokens.push({ text: '…', space: false })
        return tokens
      }
      used += piece.length + 1
      tokens.push({ text: piece, ...(part.card && { card: part.card }), space: false })
    }
  }
  return tokens
}

/** A pair of cards joined by the notes of one that mention the other. */
export type CardLink = { from: string; to: string; notes: CardNote[] }

export function cardLinks({ cards, notes }: BookCards): CardLink[] {
  const links = new Map<string, CardLink>()
  for (const note of notes) {
    if (note.card === null) continue
    const mentioned = new Set(mentionParts(note.text, cards).flatMap(({ card }) => (card && card.id !== note.card ? [card.id] : [])))
    for (const to of mentioned) {
      const key = [note.card, to].sort().join(' ')
      const link = links.get(key)
      if (link) link.notes.push(note)
      else links.set(key, { from: note.card, to, notes: [note] })
    }
  }
  return [...links.values()]
}

/** Notes elsewhere that mention a card. */
export function mentionsOf({ cards, notes }: BookCards, id: string): CardNote[] {
  return notes.filter((note) => note.card !== id && mentionParts(note.text, cards).some(({ card }) => card?.id === id))
}

/** The cards joined to one, by its own notes (`mentioned`) or only by theirs. */
export function connectionsOf(cards: BookCards, id: string): { card: Card; mentioned: boolean }[] {
  const mentions = (from: string, to: string) => notesOf(cards, from).some((note) => mentionParts(note.text, cards.cards).some(({ card }) => card?.id === to))
  return cards.cards.flatMap((card) => {
    if (card.id === id) return []
    const mentioned = mentions(id, card.id)
    return mentioned || mentions(card.id, id) ? [{ card, mentioned }] : []
  })
}

/** What is being typed after the last `@`, or null. */
export const typedMention = (text: string): string | null => /(?:^|[^\p{L}\p{N}])@([\p{L}\p{N}]*)$/u.exec(text)?.[1] ?? null

export const completeMention = (text: string, name: string) => text.replace(/@[\p{L}\p{N}]*$/u, () => `@${name} `)

/** The cards with a name where every word typed starts a word: “shir” finds “Aliena de Shiring”. */
export function searchCards(cards: readonly Card[], query: string): Card[] {
  const typed = normalizeKey(query).split(' ')
  return cards.filter(({ name }) => {
    const words = normalizeKey(name).split(' ')
    return typed.every((start) => words.some((word) => word.startsWith(start)))
  })
}

/** Those of the latest notes first, then the newest: the ones a new note is most likely about. */
export function recentCards({ cards, notes }: BookCards): Card[] {
  const last = new Map(notes.map(({ card }, index) => [card, index]))
  return [...cards].reverse().sort((a, b) => (last.get(b.id) ?? -1) - (last.get(a.id) ?? -1))
}

/** What is wrong with a name, or null. Two cards of a book cannot share one: a mention would not know which. */
export function cardNameProblem(cards: BookCards, name: string, id?: string): string | null {
  const key = normalizeKey(name)
  if (name.trim() === '') return 'Escribe un nombre.'
  if (cards.cards.some((card) => card.id !== id && normalizeKey(card.name) === key)) return 'Ya tienes una ficha con ese nombre.'
  return null
}

export function kindNameProblem(kinds: readonly CardKind[], name: string, id?: string): string | null {
  if (name.trim() === '') return 'Escribe un nombre para el tipo.'
  return kinds.some((kind) => kind.id !== id && normalizeKey(kind.name) === normalizeKey(name)) ? 'Ya tienes un tipo con ese nombre.' : null
}

export const isDefaultKind = (id: string) => DEFAULT_KINDS.some((kind) => kind.id === id)

/** Adds a kind, or changes the one with its id. */
export function saveKind(cards: BookCards, kind: CardKind): BookCards {
  const name = kind.name.trim().replace(/\s+/g, ' ')
  if (name.length > KIND_NAME_MAX || kindNameProblem([...offeredDefaults(cards.kinds), ...cards.kinds], name, kind.id)) {
    throw new RangeError(`Invalid kind ${name}`)
  }
  const saved: CardKind = { id: kind.id, name, shape: kind.shape, ...(kind.tiles && { tiles: true as const }) }
  const known = cards.kinds.some(({ id }) => id === kind.id)
  return { ...cards, kinds: known ? cards.kinds.map((k) => (k.id === kind.id ? saved : k)) : [...cards.kinds, saved] }
}

/** Removes a kind; one with cards stays. */
export function removeKind(cards: BookCards, id: string): BookCards {
  return cards.cards.some((card) => card.kind === id) ? cards : { ...cards, kinds: cards.kinds.filter((kind) => kind.id !== id) }
}

/** Adds a card, or changes the one with its id. A new name reaches the notes that mention it. */
export function saveCard(cards: BookCards, card: Card, kind: CardKind): BookCards {
  const name = card.name.trim().replace(/\s+/g, ' ')
  if (name.length > CARD_NAME_MAX || cardNameProblem(cards, name, card.id)) throw new RangeError(`Invalid card name ${name}`)
  const before = cards.cards.find(({ id }) => id === card.id)
  const first = card.first ?? before?.first
  const saved: Card = { id: card.id, kind: kind.id, name, ...(kind.tiles && card.color && { color: card.color }), ...(first && { first }) }
  const list = before ? cards.cards.map((c) => (c.id === card.id ? saved : c)) : [...cards.cards, saved]
  const kinds = isDefaultKind(kind.id) || cards.kinds.some(({ id }) => id === kind.id) ? cards.kinds : [...cards.kinds, kind]
  const renamed = before && before.name !== name
  const notes = renamed
    ? cards.notes.map((note) => ({
        ...note,
        text: mentionParts(note.text, cards.cards)
          .map((part) => (part.card?.id === card.id ? `@${name}` : part.text))
          .join(''),
      }))
    : cards.notes
  return { kinds, cards: list, notes }
}

/** Removes a card and its notes. */
export function removeCard(cards: BookCards, id: string): BookCards {
  const list = cards.cards.filter((card) => card.id !== id)
  return { ...cards, cards: list, notes: cards.notes.filter((note) => note.card !== id) }
}

/** Adds a note, or changes the one with its id. */
export function saveCardNote(cards: BookCards, note: CardNote): BookCards {
  const text = note.text.trim()
  if (text === '' || text.length > CARD_NOTE_MAX) throw new RangeError(`A note has 1 to ${CARD_NOTE_MAX} characters`)
  if (note.page !== null && (!Number.isInteger(note.page) || note.page < 1)) throw new RangeError(`Invalid page ${note.page}`)
  if (note.card !== null && !cards.cards.some(({ id }) => id === note.card)) throw new RangeError(`Unknown card ${note.card}`)
  const saved: CardNote = { id: note.id, text, page: note.page, card: note.card }
  const known = cards.notes.some(({ id }) => id === note.id)
  return { ...cards, notes: known ? cards.notes.map((n) => (n.id === note.id ? saved : n)) : [...cards.notes, saved] }
}

/** The notes of a card as one text, a paragraph each. */
export const cardText = (cards: BookCards, card: string) => notesOf(cards, card).map(({ text }) => text).join('\n')

const paragraphs = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)

export const textProblem = (text: string): string | null =>
  paragraphs(text).some((line) => line.length > CARD_NOTE_MAX) ? `Cada párrafo puede tener hasta ${CARD_NOTE_MAX} caracteres.` : null

/**
 * Changes the notes of a card from one text, a note for each paragraph. `known` are the notes the text was made from:
 * one added meanwhile somewhere else stays.
 */
export function saveCardText(cards: BookCards, card: string, text: string, known: readonly string[]): BookCards {
  if (textProblem(text)) throw new RangeError('A paragraph is too long')
  const old = cards.notes.filter((note) => note.card === card && known.includes(note.id))
  const lines = paragraphs(text)
  // A paragraph that did not change is the same note; one that did takes the place of a note that is gone.
  const kept = lines.map((line) => {
    const at = old.findIndex((note) => note.text === line)
    return at < 0 ? undefined : old.splice(at, 1)[0]
  })
  const stamp = Date.now()
  const notes = lines.map((line, index): CardNote => {
    const note = kept[index] ?? old.shift()
    return { id: note?.id ?? `n${stamp}-${index}`, text: line, page: note?.page ?? null, card }
  })
  const start = cards.notes.findIndex((note) => note.card === card && known.includes(note.id))
  const others = cards.notes.filter((note) => !(note.card === card && known.includes(note.id)))
  const before = start < 0 ? others.length : start
  return { ...cards, notes: [...others.slice(0, before), ...notes, ...others.slice(before)] }
}

/** Sets where the book first speaks of a card; null forgets it. */
export function setFirstMention(cards: BookCards, id: string, first: FirstMention | null): BookCards {
  if (first && (!Number.isInteger(first.number) || first.number < 1)) throw new RangeError(`Invalid ${first.unit} ${first.number}`)
  return {
    ...cards,
    cards: cards.cards.map((card) => {
      if (card.id !== id) return card
      const { first: _, ...rest } = card
      return first ? { ...rest, first } : rest
    }),
  }
}

export const firstMentionText = ({ unit, number }: FirstMention) => `${unit === 'page' ? 'pág.' : 'cap.'} ${number}`

export function removeCardNote(cards: BookCards, id: string): BookCards {
  return { ...cards, notes: cards.notes.filter((note) => note.id !== id) }
}

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null
const isName = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** The cards of a backup, without unknown fields; null when they are broken. */
export function parseCards(raw: unknown): BookCards | null {
  if (!isRecord(raw) || !Array.isArray(raw.kinds) || !Array.isArray(raw.cards) || !Array.isArray(raw.notes)) return null
  const kinds: CardKind[] = []
  for (const k of raw.kinds as unknown[]) {
    if (!isRecord(k) || !isName(k.id) || !isName(k.name) || !(CARD_SHAPES as readonly unknown[]).includes(k.shape)) return null
    kinds.push({ id: k.id, name: k.name, shape: k.shape as CardShape, ...(k.tiles === true && { tiles: true as const }) })
  }
  const cards: Card[] = []
  for (const c of raw.cards as unknown[]) {
    if (!isRecord(c) || !isName(c.id) || !isName(c.name) || !isName(c.kind)) return null
    if (!(c.color === undefined || (typeof c.color === 'string' && /^#[0-9A-F]{6}$/i.test(c.color)))) return null
    if (![...DEFAULT_KINDS, ...kinds].some(({ id }) => id === c.kind)) return null
    const first = c.first
    if (!(first === undefined || (isRecord(first) && (first.unit === 'page' || first.unit === 'chapter') && Number.isInteger(first.number) && (first.number as number) > 0))) return null
    cards.push({
      id: c.id, kind: c.kind, name: c.name,
      ...(c.color !== undefined && { color: c.color }),
      ...(first !== undefined && { first: { unit: first.unit as FirstMention['unit'], number: first.number as number } }),
    })
  }
  const notes: CardNote[] = []
  for (const n of raw.notes as unknown[]) {
    if (!isRecord(n) || !isName(n.id) || typeof n.text !== 'string') return null
    if (!(n.page === null || Number.isInteger(n.page))) return null
    if (!(n.card === null || cards.some(({ id }) => id === n.card))) return null
    notes.push({ id: n.id, text: n.text, page: n.page as number | null, card: n.card as string | null })
  }
  return { kinds, cards, notes }
}
