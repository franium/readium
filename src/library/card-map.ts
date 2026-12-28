import { cardGroups, cardLinks, type BookCards, type Card, type CardKind, type CardLink } from './cards.ts'

/** Where each thing of the map goes, from its middle, in dp. */
export type Point = { x: number; y: number }
export type CardMap = {
  book: Point
  hubs: (Point & { kind: CardKind })[]
  cards: (Point & { card: Card; kind: CardKind })[]
  /** Half the width and height that hold it all. */
  extent: Point
}

export const NODE = 52
/** The room a card takes with its name under the shape, on two lines at most, and a kind's pill. */
export const CARD_BOX = { width: 96, height: 92 }
export const HUB_BOX = { width: 116, height: 34 }
/** Wide enough for a whole cover inside the circle. */
export const BOOK_SIZE = 128

/** A phone is taller than wide: the rings are too. */
const STRETCH = { x: 0.9, y: 1.3 }
const HUB_RADIUS = 110
const FIRST_RING = 130
/** With one kind there is room to hang its cards well under it, and their joining line clear of its name. */
const ONLY_RING = 200
const RING_GAP = 50
/** With more cards than this, rings would leave the middle empty and push the names out of sight: they are packed instead. */
const RINGS_MAX_CARDS = 14
/** How closely places are tried when packing: outwards, and around. */
const PACK_STEP = 12
const STEP = 6
/** Ways to turn the whole map, to find the one that fits closest. Not worth its time with many cards. */
const TURNS = 24
const TURNS_MAX_CARDS = 30
/** Few cards stay together beside their kind, instead of on opposite sides of the book. */
const MAX_STEP = Math.PI / 2.4
const ONLY_STEP = Math.PI / 3
/** The window the map is most likely seen in: of the ways to turn it, the one that fills it best wins. */
const WINDOW = { x: 164, y: 245 }

/** A gentle curve between two points, cut short of the shapes at its ends, that bends away from `inner`. */
export function curveBetween(a: Point, b: Point, cutA: number, cutB: number, inner: Point, bend = 0.14): { path: string; middle: Point } {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const along = (distance: number): Point => ({ x: a.x + ((b.x - a.x) * distance) / length, y: a.y + ((b.y - a.y) * distance) / length })
  const from = along(Math.min(cutA, length / 2))
  const to = along(Math.max(length - cutB, length / 2))
  const half = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
  const outward = normal.x * (half.x - inner.x) + normal.y * (half.y - inner.y) < 0 ? -1 : 1
  const control = { x: half.x + normal.x * outward * bend * length, y: half.y + normal.y * outward * bend * length }
  const n = (value: number) => value.toFixed(1)
  return {
    path: `M${n(from.x)} ${n(from.y)}Q${n(control.x)} ${n(control.y)} ${n(to.x)} ${n(to.y)}`,
    middle: { x: (half.x + control.x) / 2, y: (half.y + control.y) / 2 },
  }
}

/** Lines stop here from the middle of a shape. */
export const CUT = NODE / 2 + 4
/** The name hangs under the shape: lines go to the shape, not to the middle of both. */
export const shapeOf = <T extends Point>({ x, y }: T): Point => ({ x, y: y - (CARD_BOX.height - NODE) / 2 })

/** The line that joins two cards. */
export const linkCurve = (a: Point, b: Point, book: Point) => curveBetween(shapeOf(a), shapeOf(b), CUT, CUT, book, 0.22)

/** How far to move what goes from `start` to `end` for it to be seen between `from` and `to`. */
export function shiftInto(start: number, end: number, from: number, to: number): number {
  return start < from || end - start > to - from ? from - start : Math.min(0, to - end)
}

/** The pill on that line. */
const REASON_BOX = { width: 64, height: 24 }
/** What a pill over something else costs, against how well the map fills its window (1 is just right). */
const COVERED = 0.06
/** Sizes to try from the first that fits: a little more room may clear a pill. */
const SPARE_STEPS = 6

type Box = Point & { width: number; height: number }
const overlap = (a: Box, b: Box) => Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2

const at = (angle: number, radius: number): Point => ({ x: Math.cos(angle) * radius * STRETCH.x, y: Math.sin(angle) * radius * STRETCH.y })

/** Kinds share the circle by how many cards they have; their cards fan out, on two rings from three on, as close as they fit. */
export function cardMap(cards: BookCards): CardMap {
  const groups = cardGroups(cards)
  if (groups.length === 0) return { book: { x: 0, y: 0 }, hubs: [], cards: [], extent: { x: BOOK_SIZE, y: BOOK_SIZE } }
  // A kind with one card still needs room for its name beside a kind with twenty.
  const least = cards.cards.length / 4 + 1
  const total = groups.reduce((sum, group) => sum + group.cards.length + least, 0)
  const turns = groups.length === 1 || cards.cards.length > TURNS_MAX_CARDS ? 1 : TURNS
  const links = turns === 1 ? [] : cardLinks(cards)
  const step = cards.cards.length > TURNS_MAX_CARDS ? STEP * 5 : STEP
  let best: CardMap | null = null
  let score = -Infinity
  let spare = turns === 1 ? 0 : SPARE_STEPS
  for (let grow = 0; ; grow += step) {
    for (let turn = 0; turn < turns; turn += 1) {
      const map = arrange(groups, total, least, grow, (turn / TURNS) * Math.PI * 2)
      if (!map) continue
      const points = fill(map) - COVERED * coveredReasons(map, links)
      if (points > score + 0.01) [best, score] = [map, points]
    }
    if (best && spare-- <= 0) return best
  }
}

const fill = ({ extent }: CardMap) => Math.min(WINDOW.x / extent.x, WINDOW.y / extent.y)

function coveredReasons(map: CardMap, links: readonly CardLink[]): number {
  if (links.length === 0) return 0
  const placed = new Map(map.cards.map((node) => [node.card.id, node]))
  const boxes: Box[] = [
    { ...map.book, width: BOOK_SIZE, height: BOOK_SIZE },
    ...map.hubs.map(({ x, y }) => ({ x, y, ...HUB_BOX })),
    ...map.cards.map(({ x, y }) => ({ x, y, ...CARD_BOX })),
  ]
  return links.filter(({ from, to }) => {
    const [a, b] = [placed.get(from), placed.get(to)]
    if (!a || !b) return false
    const reason = { ...linkCurve(a, b, map.book).middle, ...REASON_BOX }
    return boxes.some((box) => overlap(reason, box))
  }).length
}

/** Each card in the free place nearest the book, on the side of its own kind. */
function pack(groups: ReturnType<typeof cardGroups>, hubs: CardMap['hubs'], taken: Box[]): CardMap['cards'] {
  const placed: CardMap['cards'] = []
  // Out of the shape of the paper, so that a place is on the side of the kind it is seen beside.
  const angleOf = ({ x, y }: Point) => Math.atan2(y / STRETCH.y, x / STRETCH.x)
  const queues = groups.map(({ kind, cards }) => ({ kind, cards: [...cards] }))
  const sides = hubs.map(angleOf)
  const total = queues.reduce((sum, { cards }) => sum + cards.length, 0)
  const sideOf = (angle: number) => {
    const open = queues.flatMap(({ cards }, k) => (cards.length > 0 ? [k] : []))
    const away = (k: number) => Math.abs(Math.atan2(Math.sin(angle - (sides[k] ?? 0)), Math.cos(angle - (sides[k] ?? 0))))
    return open.reduce((best, k) => (away(k) < away(best) ? k : best), open[0] ?? 0)
  }
  for (let radius = BOOK_SIZE / 2; placed.length < total; radius += PACK_STEP) {
    const around = Math.ceil((2 * Math.PI * radius) / PACK_STEP)
    for (let i = 0; i < around && placed.length < total; i += 1) {
      const angle = (i / around) * Math.PI * 2
      const box = { ...at(angle, radius), ...CARD_BOX }
      if (taken.some((other) => overlap(box, other))) continue
      const queue = queues[sideOf(angle)]
      const card = queue?.cards.shift()
      if (!queue || !card) continue
      placed.push({ card, kind: queue.kind, x: box.x, y: box.y })
      taken.push(box)
    }
  }
  return placed
}

/** The map at a size and turn, or null if something falls over something else. */
function arrange(groups: ReturnType<typeof cardGroups>, total: number, least: number, grow: number, start: number): CardMap | null {
  const hubs: CardMap['hubs'] = []
  const cards: CardMap['cards'] = []
  const packed = groups.reduce((sum, group) => sum + group.cards.length, 0) > RINGS_MAX_CARDS
  const sectorOf = (count: number) => ((count + least) / total) * Math.PI * 2
  // The first kind hangs under the book.
  let turn = start + Math.PI / 2 - sectorOf(groups[0]?.cards.length ?? 0) / 2
  for (const { kind, cards: inside } of groups) {
    const sector = sectorOf(inside.length)
    const only = groups.length === 1
    const step = Math.min(sector / inside.length, only ? ONLY_STEP : MAX_STEP)
    const middle = turn + sector / 2
    hubs.push({ kind, ...at(middle, HUB_RADIUS + grow / 3) })
    if (packed) {
      turn += sector
      continue
    }
    for (const [index, card] of inside.entries()) {
      const ring = (only ? ONLY_RING : FIRST_RING) + grow + (inside.length > 2 ? index % 2 : 0) * RING_GAP
      cards.push({ card, kind, ...at(middle + step * (index - (inside.length - 1) / 2), ring) })
    }
    turn += sector
  }
  if (packed) {
    const middle = { x: 0, y: 0, width: BOOK_SIZE, height: BOOK_SIZE }
    const names = hubs.map(({ x, y }): Box => ({ x, y, ...HUB_BOX }))
    if (names.some((box, i) => overlap(box, middle) || names.some((other, j) => j > i && overlap(box, other)))) return null
    cards.push(...pack(groups, hubs, [middle, ...names]))
  }
  const boxes: Box[] = [
    { x: 0, y: 0, width: BOOK_SIZE, height: BOOK_SIZE },
    ...hubs.map(({ x, y }) => ({ x, y, ...HUB_BOX })),
    ...cards.map(({ x, y }) => ({ x, y, ...CARD_BOX })),
  ]
  if (boxes.some((a, i) => boxes.some((b, j) => j > i && overlap(a, b)))) return null
  const [left, right] = [Math.min(...boxes.map((b) => b.x - b.width / 2)), Math.max(...boxes.map((b) => b.x + b.width / 2))]
  const [top, bottom] = [Math.min(...boxes.map((b) => b.y - b.height / 2)), Math.max(...boxes.map((b) => b.y + b.height / 2))]
  // The middle of the map is that of what it holds, not the book: with one kind, all hangs on one side.
  const shift = <T extends Point>(point: T): T => ({ ...point, x: point.x - (left + right) / 2, y: point.y - (top + bottom) / 2 })
  return { book: shift({ x: 0, y: 0 }), hubs: hubs.map(shift), cards: cards.map(shift), extent: { x: (right - left) / 2, y: (bottom - top) / 2 } }
}
