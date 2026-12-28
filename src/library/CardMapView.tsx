import { Image } from 'expo-image'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg'
import { Button } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { motion, radius, spacing, useTheme } from '@/ui/theme'
import { swipeStep } from '@/ui/useSideSwipe'
import { largeCoverUrl, type Book } from './book'
import { BOOK_SIZE, CARD_BOX, cardMap, curveBetween, CUT, HUB_BOX, linkCurve, NODE, shapeOf, shiftInto, type Point } from './card-map'
import { NoteText } from './CardNotes'
import { cardLinks, kindLabel, kindOf, NO_CARDS, notesOf } from './cards'
import { CardFigure, ShapeView } from './CardShape'

/** Smaller than this the names cannot be read: a larger map opens in the middle, to be dragged. */
const MIN_OPEN_SCALE = 0.6
/** A map of two or three cards grows a little to fill the paper. */
const MAX_OPEN_SCALE = 1.25
const [MIN_SCALE, MAX_SCALE] = [0.2, 2.5]
/** The controls at the foot. */
const PANEL_ROOM = 72
const ZOOM_STEP = 1.4
/** The dots of the paper, this far apart. */
const GRID = 20
/** With more joined pairs than this, only those of the chosen card say why. */
const LABELLED_LINKS = 6
/** And with more than this, the lines are drawn fainter. */
const CLEAR_LINKS = 12

type Props = {
  book: Book
  /** The card to open on. */
  start?: string
  onOpen: (card: string) => void
  /** Swiped to the right with nothing more of the map on its left. */
  onBack: () => void
}

/** The cards around their book, joined to their kind and to those their notes mention. Drag it, or pinch it. */
export function CardMapView({ book, start, onOpen, onBack }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotion()
  const cards = book.cards ?? NO_CARDS
  const map = useMemo(() => cardMap(cards), [cards])
  const links = useMemo(() => cardLinks(cards), [cards])
  const [selected, setSelected] = useState<string | null>(start ?? null)
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const [panelHeight, setPanelHeight] = useState(0)
  const resize = (width: number, height: number) =>
    setFrame((before) => (before.width === width && before.height === height ? before : { width, height }))
  const root = useRef<ComponentRef<typeof View>>(null)
  // Before the first paint: waiting for onLayout shows the paper empty for a moment.
  useLayoutEffect(() => {
    root.current?.measure((_x, _y, width, height) => resize(width, height))
  }, [])

  const fit = Math.min(MAX_OPEN_SCALE, Math.max(MIN_OPEN_SCALE, Math.min(frame.width / 2 / map.extent.x, (frame.height - PANEL_ROOM) / 2 / map.extent.y)))
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const zoom = useSharedValue(1)

  const [middleX, middleY] = [frame.width / 2, (frame.height - PANEL_ROOM) / 2]
  /** Whether the drag under way can leave the map: it began at its left edge, and with one finger. */
  const leaves = useSharedValue(false)
  const pan = usePanGesture({
    onActivate: () => {
      'worklet'
      leaves.set(middleX + x.get() - map.extent.x * fit * zoom.get() >= 0)
    },
    onUpdate: (event) => {
      'worklet'
      x.set(x.get() + event.changeX)
      y.set(y.get() + event.changeY)
    },
    onDeactivate: (event) => {
      'worklet'
      if (event.canceled || !leaves.get() || Math.abs(event.translationY) > Math.abs(event.translationX)) return
      if (swipeStep(event) === -1) scheduleOnRN(onBack)
    },
  })
  const pinch = usePinchGesture({
    onUpdate: (event) => {
      'worklet'
      leaves.set(false)
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit * zoom.get() * event.scaleChange))
      const ratio = next / (fit * zoom.get())
      // What is between the fingers stays between them.
      const [fx, fy] = [event.focalX - middleX, event.focalY - middleY]
      x.set(fx - (fx - x.get()) * ratio)
      y.set(fy - (fy - y.get()) * ratio)
      zoom.set(next / fit)
    },
  })
  const gesture = useSimultaneousGestures(pan, pinch)
  const canvas = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: fit * zoom.get() }] }))
  /** All of the map, with nothing chosen: the panel would cover a part of it. */
  const center = () => {
    setSelected(null)
    for (const [value, home] of [[x, 0], [y, 0], [zoom, 1]] as const) value.set(reduceMotion ? home : withSpring(home, motion.defaultSpatial))
  }

  const zoomBy = (factor: number) => {
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit * zoom.get() * factor))
    const ratio = next / (fit * zoom.get())
    // What is in the middle stays there.
    for (const [value, end] of [[x, x.get() * ratio], [y, y.get() * ratio], [zoom, next / fit]] as const) value.set(reduceMotion ? end : withSpring(end, motion.defaultSpatial))
  }
  // The paper follows the finger; a grid that repeats only needs to move within one square.
  const paper = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() % GRID }, { translateY: y.get() % GRID }] }))

  const { extent } = map
  const placed = new Map(map.cards.map((node) => [node.card.id, node]))
  const near = new Set(links.flatMap(({ from, to }) => (from === selected ? [to] : to === selected ? [from] : [])))
  const chosen = selected === null ? undefined : placed.get(selected)
  const onCanvas = ({ x: left, y: top }: Point): Point => ({ x: extent.x + left, y: extent.y + top })
  const middle = onCanvas(map.book)

  // The panel of the chosen card rises over the map: the card moves out from under it.
  useEffect(() => {
    const node = map.cards.find(({ card }) => card.id === selected)
    if (!node || frame.width === 0 || panelHeight === 0) return
    const scale = fit * zoom.get()
    const [left, top] = [middleX + x.get() + (node.x - CARD_BOX.width / 2) * scale, middleY + y.get() + (node.y - CARD_BOX.height / 2) * scale]
    const moves = [
      [x, shiftInto(left, left + CARD_BOX.width * scale, spacing.md, frame.width - spacing.md)],
      [y, shiftInto(top, top + CARD_BOX.height * scale, spacing.md, frame.height - PANEL_ROOM - panelHeight - spacing.md)],
    ] as const
    for (const [value, by] of moves) {
      if (by !== 0) value.set(reduceMotion ? value.get() + by : withSpring(value.get() + by, motion.defaultSpatial))
    }
  }, [selected, panelHeight, frame, map, fit, middleX, middleY, reduceMotion, x, y, zoom])

  // Fainter with a card chosen: they would show through the faded ones, over their names.
  const branch = { fill: 'none', stroke: theme.outline, strokeOpacity: selected === null ? 0.5 : 0.18, strokeWidth: 3, strokeLinecap: 'round' } as const
  const joined = links.flatMap((link) => {
    const [a, b] = [placed.get(link.from), placed.get(link.to)]
    if (!a || !b) return []
    const on = link.from === selected || link.to === selected
    return [{ key: `${link.from} ${link.to}`, on, count: link.notes.length, curve: linkCurve(onCanvas(a), onCanvas(b), middle) }]
  })
  const quote = chosen ? (notesOf(cards, chosen.card.id)[0] ?? links.find(({ to }) => to === selected)?.notes[0]) : undefined

  return (
    <View
      ref={root}
      collapsable={false}
      style={[styles.root, { backgroundColor: theme.surfaceContainerLow, marginBottom: insets.bottom + spacing.lg }]}
      onLayout={({ nativeEvent: { layout } }) => resize(layout.width, layout.height)}
    >
      <Animated.View pointerEvents="none" style={[styles.paper, paper]}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="dots" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
              <Circle cx={GRID / 2} cy={GRID / 2} r={1} fill={theme.outline} fillOpacity={0.35} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#dots)" />
        </Svg>
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <View style={styles.window}>
          {frame.width > 0 ? (
            <Animated.View
              style={[styles.canvas, { width: extent.x * 2, height: extent.y * 2, left: middleX - extent.x, top: middleY - extent.y }, canvas]}
            >
              <Svg width={extent.x * 2} height={extent.y * 2} style={StyleSheet.absoluteFill} pointerEvents="none">
                {map.hubs.map((hub) => (
                  <Path key={hub.kind.id} d={curveBetween(onCanvas(map.book), onCanvas(hub), 0, 0, middle).path} {...branch} />
                ))}
                {map.cards.map((node) => {
                  const hub = map.hubs.find(({ kind }) => kind.id === node.kind.id)
                  return hub ? <Path key={node.card.id} d={curveBetween(onCanvas(hub), onCanvas(shapeOf(node)), 0, CUT, middle).path} {...branch} /> : null
                })}
                {joined.map(({ key, on, curve }) => (
                  <Path
                    key={key}
                    d={curve.path}
                    fill="none"
                    stroke={on ? theme.primary : theme.outline}
                    strokeWidth={on ? 4 : 2}
                    // Many at once are a tangle, and beside a chosen card the rest are only the background.
                    strokeOpacity={on ? 1 : selected !== null ? 0.25 : joined.length <= CLEAR_LINKS ? 1 : 0.4}
                    strokeLinecap="round"
                    strokeDasharray={[4, 7]}
                  />
                ))}
              </Svg>
              <View style={[styles.book, { left: middle.x - BOOK_SIZE / 2, top: middle.y - BOOK_SIZE / 2 }]}>
                <BookFigure book={book} />
              </View>
              {map.hubs.map((hub) => (
                <View
                  key={hub.kind.id}
                  style={[styles.hub, { left: extent.x + hub.x - HUB_BOX.width / 2, top: extent.y + hub.y - HUB_BOX.height / 2 }]}
                >
                  <View style={[styles.pill, { backgroundColor: theme.secondaryContainer }]}>
                    <Text variant="titleMedium" color={theme.onSecondaryContainer} numberOfLines={1} allowFontScaling={false}>
                      {hub.kind.name}
                    </Text>
                  </View>
                </View>
              ))}
              {map.cards.map(({ card, kind, ...place }) => (
                <PressableScale
                  key={card.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${card.name}, ${kind.name}`}
                  accessibilityState={{ selected: card.id === selected }}
                  onPress={() => setSelected(card.id === selected ? null : card.id)}
                  haptic
                  style={[
                    styles.card,
                    { left: extent.x + place.x - CARD_BOX.width / 2, top: extent.y + place.y - CARD_BOX.height / 2 },
                    selected !== null && card.id !== selected && !near.has(card.id) && styles.faded,
                  ]}
                >
                  <CardFigure card={card} kind={kind} size={NODE} selected={card.id === selected} />
                  <Text variant="labelLarge" numberOfLines={2} allowFontScaling={false} style={[styles.name, { backgroundColor: theme.surfaceContainerLow }]}>
                    {card.name}
                  </Text>
                </PressableScale>
              ))}
              {/* Why the two are joined, on the line itself. */}
              {joined.map(({ key, on, count, curve }) =>
                on || (selected === null && joined.length <= LABELLED_LINKS) ? (
                  <View key={key} pointerEvents="none" style={[styles.reason, { left: curve.middle.x - REASON_WIDTH / 2, top: curve.middle.y - REASON_HEIGHT / 2 }]}>
                    <View style={[styles.reasonPill, { backgroundColor: theme.surfaceContainerLowest, borderColor: on ? theme.primary : theme.outlineVariant }]}>
                      <Text variant="labelSmall" color={theme.onSurfaceVariant} allowFontScaling={false}>
                        {count === 1 ? 'mención' : `${count} menciones`}
                      </Text>
                    </View>
                  </View>
                ) : null,
              )}
            </Animated.View>
          ) : null}
        </View>
      </GestureDetector>
      <View style={[styles.zoom, { backgroundColor: theme.surfaceContainerLowest }]}>
        <IconButton icon="remove" accessibilityLabel="Alejar" onPress={() => zoomBy(1 / ZOOM_STEP)} />
        <IconButton icon="add" accessibilityLabel="Acercar" onPress={() => zoomBy(ZOOM_STEP)} />
      </View>
      <Button label="Centrar" variant="tonal" icon="center_focus_strong" onPress={center} style={styles.centerButton} />
      {chosen ? (
        <View
          accessibilityLiveRegion="polite"
          onLayout={(event) => setPanelHeight(Math.round(event.nativeEvent.layout.height))}
          style={[styles.panel, { backgroundColor: theme.primaryContainer }]}
        >
          <View style={styles.panelHead}>
            <Text variant="titleLarge" color={theme.onPrimaryContainer} numberOfLines={2} style={styles.flex}>
              {chosen.card.name}
            </Text>
            <Button label="Ver ficha" onPress={() => onOpen(chosen.card.id)} />
          </View>
          {quote ? (
            <NoteText text={quote.text} cards={cards.cards} variant="bodyMedium" color={theme.onPrimaryContainer} limit={90} />
          ) : (
            <Text variant="bodyMedium" color={theme.onPrimaryContainer}>
              {kindLabel(kindOf(cards, chosen.card))}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  )
}

/** The book in the middle: its cover, round, in a scalloped frame; its title when there is no cover to show. */
function BookFigure({ book }: { book: Book }) {
  const theme = useTheme()
  const [failed, setFailed] = useState<readonly string[]>([])
  const cover = [largeCoverUrl(book.coverUrl), book.coverUrl].find((uri) => uri && !failed.includes(uri))
  return (
    <>
      <View style={StyleSheet.absoluteFill}>
        <ShapeView shape="cookie" size={BOOK_SIZE} color={theme.primary} />
      </View>
      {cover ? (
        <Image
          source={{ uri: cover }}
          onError={() => setFailed((before) => [...before, cover])}
          accessible
          accessibilityLabel={book.title}
          contentFit="cover"
          cachePolicy="memory-disk"
          style={styles.bookCover}
        />
      ) : (
        <Text variant="figure" emphasized color={theme.onPrimary} numberOfLines={3} allowFontScaling={false} style={styles.bookTitle}>
          {book.title}
        </Text>
      )}
    </>
  )
}

/** The widest circle inside the lobes of the frame, with a little of it around. */
const BOOK_COVER = 86

/** Room for the longest reason, centred on its line. */
const REASON_WIDTH = 110
const REASON_HEIGHT = 22

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, overflow: 'hidden', borderRadius: radius.card, marginHorizontal: spacing.gutter },
  paper: { position: 'absolute', top: -GRID, right: -GRID, bottom: -GRID, left: -GRID },
  window: { flex: 1 },
  canvas: { position: 'absolute' },
  book: { position: 'absolute', width: BOOK_SIZE, height: BOOK_SIZE, alignItems: 'center', justifyContent: 'center' },
  bookCover: { width: BOOK_COVER, height: BOOK_COVER, borderRadius: BOOK_COVER / 2 },
  bookTitle: { textAlign: 'center', paddingHorizontal: spacing.sm },
  hub: { position: 'absolute', ...HUB_BOX, alignItems: 'center' },
  pill: { height: HUB_BOX.height, maxWidth: HUB_BOX.width, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.full },
  card: { position: 'absolute', ...CARD_BOX, alignItems: 'center' },
  faded: { opacity: 0.35 },
  panel: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: PANEL_ROOM,
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.card,
  },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { textAlign: 'center' },
  zoom: { position: 'absolute', left: spacing.md, bottom: spacing.md, flexDirection: 'row', borderRadius: radius.full },
  centerButton: { position: 'absolute', right: spacing.md, bottom: spacing.md },
  reason: { position: 'absolute', width: REASON_WIDTH, height: REASON_HEIGHT, alignItems: 'center' },
  reasonPill: { height: REASON_HEIGHT, justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: 1, borderRadius: radius.full },
})
