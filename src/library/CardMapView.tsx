import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import Svg, { Line } from 'react-native-svg'
import { Button } from '@/ui/Button'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { motion, radius, spacing, useTheme } from '@/ui/theme'
import type { Book } from './book'
import { BOOK_SIZE, CARD_BOX, cardMap, HUB_BOX, lineBetween, NODE, type Point } from './card-map'
import { NoteText } from './CardNotes'
import { cardLinks, kindOf, NO_CARDS, notesOf } from './cards'
import { CardFigure, ShapeView } from './CardShape'

/** Smaller than this the names cannot be read: a larger map opens in the middle, to be dragged. */
const MIN_OPEN_SCALE = 0.6
const [MIN_SCALE, MAX_SCALE] = [0.2, 2.5]
const PANEL_ROOM = 112
/** Lines stop here from the middle of a shape. */
const CUT = NODE / 2 + 4

/** The cards around their book, joined to their kind and to those their notes mention. Drag it, or pinch it. */
export function CardMapView({ book, onOpen }: { book: Book; onOpen: (card: string) => void }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const cards = book.cards ?? NO_CARDS
  const map = useMemo(() => cardMap(cards), [cards])
  const links = useMemo(() => cardLinks(cards), [cards])
  const [selected, setSelected] = useState<string | null>(null)
  const [frame, setFrame] = useState({ width: 0, height: 0 })

  const fit = Math.min(1, Math.max(MIN_OPEN_SCALE, Math.min(frame.width / 2 / map.extent.x, (frame.height - PANEL_ROOM) / 2 / map.extent.y)))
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

  const { extent } = map
  const placed = new Map(map.cards.map((node) => [node.card.id, node]))
  const near = new Set(links.flatMap(({ from, to }) => (from === selected ? [to] : to === selected ? [from] : [])))
  const chosen = selected === null ? undefined : placed.get(selected)
  const onCanvas = ({ x: left, y: top }: Point): Point => ({ x: extent.x + left, y: extent.y + top })
  // The name hangs under the shape: lines go to the shape, not to the middle of both.
  const shapeOf = (at: Point) => onCanvas({ x: at.x, y: at.y - (CARD_BOX.height - NODE) / 2 })
  const quote = chosen ? (notesOf(cards, chosen.card.id)[0] ?? links.find(({ to }) => to === selected)?.notes[0]) : undefined

  return (
    <View style={styles.root} onLayout={(event) => setFrame(event.nativeEvent.layout)}>
      <GestureDetector gesture={gesture}>
        <View style={styles.window}>
          {frame.width > 0 ? (
            <Animated.View
              style={[styles.canvas, { width: extent.x * 2, height: extent.y * 2, left: middleX - extent.x, top: middleY - extent.y }, canvas]}
            >
              <Svg width={extent.x * 2} height={extent.y * 2} style={StyleSheet.absoluteFill} pointerEvents="none">
                {map.hubs.map((hub) => (
                  <Line key={hub.kind.id} x1={extent.x} y1={extent.y} x2={extent.x + hub.x} y2={extent.y + hub.y} stroke={theme.outline} strokeOpacity={0.5} strokeWidth={3} />
                ))}
                {map.cards.map((node) => {
                  const hub = map.hubs.find(({ kind }) => kind.id === node.kind.id)
                  if (!hub) return null
                  const { from, to } = lineBetween(onCanvas(hub), shapeOf(node), 0, CUT)
                  return <Line key={node.card.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={theme.outline} strokeOpacity={0.5} strokeWidth={3} />
                })}
                {links.map((link) => {
                  const [a, b] = [placed.get(link.from), placed.get(link.to)]
                  if (!a || !b) return null
                  const on = link.from === selected || link.to === selected
                  const { from, to } = lineBetween(shapeOf(a), shapeOf(b), CUT, CUT)
                  return (
                    <Line
                      key={`${link.from} ${link.to}`}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={on ? theme.primary : theme.outline}
                      strokeWidth={on ? 5 : 2}
                      strokeLinecap="round"
                      strokeDasharray={on ? undefined : [2, 7]}
                    />
                  )
                })}
              </Svg>
              <View style={[styles.book, { left: extent.x - BOOK_SIZE / 2, top: extent.y - BOOK_SIZE / 2 }]}>
                <View style={StyleSheet.absoluteFill}>
                  <ShapeView shape="cookie" size={BOOK_SIZE} color={theme.inverseSurface} />
                </View>
                <Text variant="figure" emphasized color={theme.inverseOnSurface} numberOfLines={3} allowFontScaling={false} style={styles.bookTitle}>
                  {book.title}
                </Text>
              </View>
              {map.hubs.map((hub) => (
                <View
                  key={hub.kind.id}
                  style={[styles.hub, { left: extent.x + hub.x - HUB_BOX.width / 2, top: extent.y + hub.y - HUB_BOX.height / 2 }]}
                >
                  <View style={[styles.pill, { backgroundColor: theme.surfaceContainerHigh }]}>
                    <Text variant="titleMedium" numberOfLines={1} allowFontScaling={false}>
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
                  <Text variant="titleMedium" numberOfLines={1} allowFontScaling={false} style={{ backgroundColor: theme.surface }}>
                    {card.name}
                  </Text>
                </PressableScale>
              ))}
            </Animated.View>
          ) : null}
        </View>
      </GestureDetector>
      {chosen ? (
        <View accessibilityLiveRegion="polite" style={[styles.panel, { backgroundColor: theme.primaryContainer }]}>
          <View style={styles.flex}>
            <Text variant="titleLarge" color={theme.onPrimaryContainer} numberOfLines={1}>
              {chosen.card.name}
            </Text>
            {quote ? (
              <NoteText text={quote.text} cards={cards.cards} variant="bodyMedium" color={theme.onPrimaryContainer} lines={2} />
            ) : (
              <Text variant="bodyMedium" color={theme.onPrimaryContainer}>
                {kindOf(cards, chosen.card).name}
              </Text>
            )}
          </View>
          <Button label="Ver ficha" onPress={() => onOpen(chosen.card.id)} />
        </View>
      ) : (
        <View style={styles.centerButton}>
          <Button label="Centrar" variant="tonal" onPress={center} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, overflow: 'hidden' },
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
    left: spacing.gutter,
    right: spacing.gutter,
    bottom: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
  },
  centerButton: { position: 'absolute', right: spacing.gutter, bottom: spacing.lg },
})
