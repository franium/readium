import { cardGroups, type BookCards, type Card, type CardKind } from './cards.ts'

/** Where each thing of the map goes, from the book in the middle, in dp. */
export type Point = { x: number; y: number }
export type CardMap = {
  hubs: (Point & { kind: CardKind })[]
  cards: (Point & { card: Card; kind: CardKind })[]
  /** Half the width and height that hold it all. */
  extent: Point
}

export const NODE = 52
/** The room a card takes with its name under the shape, and a kind's pill. */
export const CARD_BOX = { width: 88, height: 78 }
export const HUB_BOX = { width: 116, height: 34 }
export const BOOK_SIZE = 104

/** A phone is taller than wide: the rings are too. */
const STRETCH = { x: 0.72, y: 1.3 }
const HUB_RADIUS = 96
const FIRST_RING = 150
const RING_GAP = 66
const STEP = 6
/** Ways to turn the whole map, to find the one that fits closest. Not worth its time with many cards. */
const TURNS = 24
const TURNS_MAX_CARDS = 30

/** A line between two points, cut short of the shapes at its ends. */
export function lineBetween(a: Point, b: Point, cutA: number, cutB: number): { from: Point; to: Point } {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const along = (distance: number): Point => ({ x: a.x + ((b.x - a.x) * distance) / length, y: a.y + ((b.y - a.y) * distance) / length })
  return { from: along(Math.min(cutA, length / 2)), to: along(Math.max(length - cutB, length / 2)) }
}

type Box = Point & { width: number; height: number }
const overlap = (a: Box, b: Box) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2

const at = (angle: number, radius: number): Point => ({ x: Math.cos(angle) * radius * STRETCH.x, y: Math.sin(angle) * radius * STRETCH.y })

/** Kinds share the circle by how many cards they have; their cards fan out on two rings, as close as they fit. */
export function cardMap(cards: BookCards): CardMap {
  const groups = cardGroups(cards)
  if (groups.length === 0) return { hubs: [], cards: [], extent: { x: BOOK_SIZE, y: BOOK_SIZE } }
  // A kind with one card still needs room for its name beside a kind with twenty.
  const least = cards.cards.length / 4 + 1
  const total = groups.reduce((sum, group) => sum + group.cards.length + least, 0)
  const turns = cards.cards.length > TURNS_MAX_CARDS ? 1 : TURNS
  const step = cards.cards.length > TURNS_MAX_CARDS ? STEP * 5 : STEP
  for (let grow = 0; ; grow += step) {
    for (let turn = 0; turn < turns; turn += 1) {
      const map = arrange(groups, total, least, grow, (turn / TURNS) * Math.PI * 2)
      if (map) return map
    }
  }
}

/** The map at a size and turn, or null if something falls over something else. */
function arrange(groups: ReturnType<typeof cardGroups>, total: number, least: number, grow: number, start: number): CardMap | null {
  const hubs: CardMap['hubs'] = []
  const cards: CardMap['cards'] = []
  let turn = start - Math.PI * 0.75
  for (const { kind, cards: inside } of groups) {
    const sector = ((inside.length + least) / total) * Math.PI * 2
    hubs.push({ kind, ...at(turn + sector / 2, HUB_RADIUS + grow / 3) })
    for (const [index, card] of inside.entries()) {
      const ring = FIRST_RING + grow + (cards.length % 2) * RING_GAP
      cards.push({ card, kind, ...at(turn + (sector / inside.length) * (index + 0.5), ring) })
    }
    turn += sector
  }
  const boxes: Box[] = [
    { x: 0, y: 0, width: BOOK_SIZE, height: BOOK_SIZE },
    ...hubs.map(({ x, y }) => ({ x, y, ...HUB_BOX })),
    ...cards.map(({ x, y }) => ({ x, y, ...CARD_BOX })),
  ]
  if (boxes.some((a, i) => boxes.some((b, j) => j > i && overlap(a, b)))) return null
  const extent = {
    x: Math.max(...boxes.map((b) => Math.abs(b.x) + b.width / 2)),
    y: Math.max(...boxes.map((b) => Math.abs(b.y) + b.height / 2)),
  }
  return { hubs, cards, extent }
}
