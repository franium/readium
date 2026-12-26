import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg'
import { Button } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { motion, radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { BOOK_SIZE, CARD_BOX, cardMap, curveBetween, CUT, HUB_BOX, linkCurve, NODE, shapeOf, type Point } from './card-map'
import { NoteText } from './CardNotes'
import { cardLinks, kindOf, NO_CARDS, notesOf } from './cards'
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

/** The cards around their book, joined to their kind and to those their notes mention. Drag it, or pinch it. */
export function CardMapView({ book, start, onOpen }: { book: Book; /** The card to open on. */ start?: string; onOpen: (card: string) => void }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotion()
  const cards = book.cards ?? NO_CARDS
  const map = useMemo(() => cardMap(cards), [cards])
  const links = useMemo(() => cardLinks(cards), [cards])
  const [selected, setSelected] = useState<string | null>(start ?? null)
  const [frame, setFrame] = useState({ width: 0, height: 0 })

  const fit = Math.min(MAX_OPEN_SCALE, Math.max(MIN_OPEN_SCALE, Math.min(frame.width / 2 / map.extent.x, (frame.height - PANEL_ROOM) / 2 / map.extent.y)))
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const zoom = useSharedValue(1)

  const pan = usePanGesture({
    onUpdate: (event) => {
      'worklet'
      x.set(x.get() + event.changeX)
      y.set(y.get() + event.changeY)
    },
  })
  const [middleX, middleY] = [frame.width / 2, (frame.height - PANEL_ROOM) / 2]
  const pinch = usePinchGesture({
    onUpdate: (event) => {
      'worklet'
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
  const center = () => {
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
  const branch = { fill: 'none', stroke: theme.outline, strokeOpacity: 0.5, strokeWidth: 3, strokeLinecap: 'round' } as const
  const joined = links.flatMap((link) => {
    const [a, b] = [placed.get(link.from), placed.get(link.to)]
    if (!a || !b) return []
    const on = link.from === selected || link.to === selected
    return [{ key: `${link.from} ${link.to}`, on, count: link.notes.length, curve: linkCurve(onCanvas(a), onCanvas(b), middle) }]
  })
  const quote = chosen ? (notesOf(cards, chosen.card.id)[0] ?? links.find(({ to }) => to === selected)?.notes[0]) : undefined

  return (
    <View style={[styles.root, { backgroundColor: theme.surfaceContainerLow, marginBottom: insets.bottom + spacing.lg }]} onLayout={(event) => setFrame(event.nativeEvent.layout)}>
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
                    strokeLinecap="round"
                    strokeDasharray={[4, 7]}
                  />
                ))}
              </Svg>
              <View style={[styles.book, { left: middle.x - BOOK_SIZE / 2, top: middle.y - BOOK_SIZE / 2 }]}>
                <View style={StyleSheet.absoluteFill}>
                  <ShapeView shape="cookie" size={BOOK_SIZE} color={theme.primary} />
                </View>
                <Text variant="figure" emphasized color={theme.onPrimary} numberOfLines={3} allowFontScaling={false} style={styles.bookTitle}>
                  {book.title}
                </Text>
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
                  <Text variant="titleMedium" numberOfLines={1} allowFontScaling={false} style={{ backgroundColor: theme.surfaceContainerLow }}>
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
        <View accessibilityLiveRegion="polite" style={[styles.panel, { backgroundColor: theme.primaryContainer }]}>
          <View style={styles.flex}>
            <Text variant="titleLarge" color={theme.onPrimaryContainer} numberOfLines={1}>
              {chosen.card.name}
            </Text>
            {quote ? (
              <NoteText text={quote.text} cards={cards.cards} variant="bodyMedium" color={theme.onPrimaryContainer} limit={90} />
            ) : (
              <Text variant="bodyMedium" color={theme.onPrimaryContainer}>
                {kindOf(cards, chosen.card).name}
              </Text>
            )}
          </View>
          <Button label="Ver ficha" onPress={() => onOpen(chosen.card.id)} />
        </View>
      ) : null}
    </View>
  )
}

/** Room for the longest reason, centred on its line. */
const REASON_WIDTH = 110
const REASON_HEIGHT = 22

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, overflow: 'hidden', borderRadius: radius.card, marginHorizontal: spacing.lg },
  paper: { position: 'absolute', top: -GRID, right: -GRID, bottom: -GRID, left: -GRID },
  window: { flex: 1 },
  canvas: { position: 'absolute' },
  book: { position: 'absolute', width: BOOK_SIZE, height: BOOK_SIZE, alignItems: 'center', justifyContent: 'center' },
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
  },
  zoom: { position: 'absolute', left: spacing.md, bottom: spacing.md, flexDirection: 'row', borderRadius: radius.full },
  centerButton: { position: 'absolute', right: spacing.md, bottom: spacing.md },
  reason: { position: 'absolute', width: REASON_WIDTH, height: REASON_HEIGHT, alignItems: 'center' },
  reasonPill: { height: REASON_HEIGHT, justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: 1, borderRadius: radius.full },
})
