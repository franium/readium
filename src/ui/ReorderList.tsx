import { useEffect, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  interpolateColor,
  measure,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { haptic } from './haptics'
import { Icon } from './Icon'
import { motion, spacing, useTheme } from './theme'

/** Dragging this close to an end of the list scrolls it, faster the closer it gets. */
const EDGE = 96
const MAX_SCROLL_PER_MS = 0.9
const LIFTED_SCALE = 1.02

type Props<T> = {
  items: readonly T[]
  /** Every row is this tall: where a row goes follows from its place alone. */
  rowHeight: number
  renderItem: (item: T) => ReactNode
  /** What a screen reader calls the row. */
  labelOf: (item: T) => string
  /** Called with every id in the new order once a row is dropped in another place. */
  onReorder: (ids: string[]) => void
  scrollY: SharedValue<number>
  paddingBottom: number
}

function moveTo(ids: readonly string[], id: string, place: number): string[] {
  'worklet'
  const next = ids.filter((other) => other !== id)
  next.splice(place, 0, id)
  return next
}

/** A list whose rows move by dragging their handle, or with the screen reader's actions. */
export function ReorderList<T extends { id: string }>({
  items,
  rowHeight,
  renderItem,
  labelOf,
  onReorder,
  scrollY,
  paddingBottom,
}: Props<T>) {
  const ids = items.map((item) => item.id)
  const list = useAnimatedRef<Animated.ScrollView keyboardShouldPersistTaps="handled">()
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  /** The order on screen; while a row is dragged it runs ahead of `items`. */
  const order = useSharedValue<string[]>(ids)

  // Follow changes from outside, such as undo. By value: the books change for other reasons too.
  const idsKey = JSON.stringify(ids)
  useEffect(() => {
    order.set(JSON.parse(idsKey) as string[])
  }, [idsKey, order])

  return (
    <Animated.ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} ref={list} onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom }}>
      <View style={{ height: items.length * rowHeight }}>
        {items.map((item, index) => (
          <Row
            key={item.id}
            id={item.id}
            index={index}
            count={items.length}
            height={rowHeight}
            label={labelOf(item)}
            order={order}
            list={list}
            scrollY={scrollY}
            paddingBottom={paddingBottom}
            onDrop={onReorder}
            onStep={(by) => onReorder(moveTo(ids, item.id, index + by))}
          >
            {renderItem(item)}
          </Row>
        ))}
      </View>
    </Animated.ScrollView>
  )
}

type RowProps = {
  id: string
  index: number
  count: number
  height: number
  label: string
  order: SharedValue<string[]>
  list: ReturnType<typeof useAnimatedRef<Animated.ScrollView keyboardShouldPersistTaps="handled">>
  scrollY: SharedValue<number>
  paddingBottom: number
  onDrop: (ids: string[]) => void
  onStep: (by: 1 | -1) => void
  children: ReactNode
}

function Row({ id, index, count, height, label, order, list, scrollY, paddingBottom, onDrop, onStep, children }: RowProps) {
  const theme = useTheme()
  const y = useSharedValue(index * height)
  const lift = useSharedValue(0)
  const dragging = useSharedValue(false)
  const finger = useSharedValue(0)
  /** From the top of the row to the finger that holds it. */
  const grip = useSharedValue(0)
  const viewport = useSharedValue({ top: 0, height: 0 })
  const offset = useSharedValue(0)
  const startPlace = useSharedValue(index)

  useAnimatedReaction(
    () => order.get().indexOf(id),
    (place, previous) => {
      if (place < 0 || previous === null || place === previous || dragging.get()) return
      y.set(withSpring(place * height, motion.defaultSpatial))
    },
  )

  // By frame and not by touch: the list keeps scrolling while the finger rests near an end.
  const frame = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (!dragging.get()) return
    const { top, height: visible } = viewport.get()
    const at = finger.get() - top
    const pull = at < EDGE ? -(EDGE - at) / EDGE : at > visible - EDGE ? (at - visible + EDGE) / EDGE : 0
    if (pull !== 0) {
      const end = Math.max(0, count * height + paddingBottom - visible)
      const by = Math.min(1, Math.max(-1, pull)) * MAX_SCROLL_PER_MS * (timeSincePreviousFrame ?? 0)
      const next = Math.min(end, Math.max(0, offset.get() + by))
      if (next !== offset.get()) {
        offset.set(next)
        scrollTo(list, 0, next, false)
      }
    }
    const rowTop = Math.min((count - 1) * height, Math.max(0, at + offset.get() - grip.get()))
    y.set(rowTop)

    const place = Math.round(rowTop / height)
    if (order.get().indexOf(id) === place) return
    order.set(moveTo(order.get(), id, place))
    scheduleOnRN(haptic.tick)
  }, false)
  const follow = (active: boolean) => frame.setActive(active)

  const pan = usePanGesture({
    // Ahead of the list's own scroll, which waits for a longer move.
    minDistance: 1,
    onActivate: (event) => {
      const box = measure(list)
      if (!box) return
      viewport.set({ top: box.pageY, height: box.height })
      offset.set(scrollY.get())
      finger.set(event.absoluteY)
      startPlace.set(order.get().indexOf(id))
      grip.set(event.absoluteY - box.pageY + scrollY.get() - startPlace.get() * height)
      dragging.set(true)
      lift.set(withSpring(1, motion.fastEffects))
      scheduleOnRN(haptic.toggle)
      scheduleOnRN(follow, true)
    },
    onUpdate: (event) => {
      finger.set(event.absoluteY)
    },
    onDeactivate: (event) => {
      if (!dragging.get()) return
      dragging.set(false)
      scheduleOnRN(follow, false)
      lift.set(withSpring(0, motion.defaultEffects))
      if (event.canceled) order.set(moveTo(order.get(), id, startPlace.get()))
      const place = order.get().indexOf(id)
      y.set(withSpring(place * height, motion.defaultSpatial))
      if (place !== startPlace.get()) scheduleOnRN(onDrop, order.get())
    },
  })

  const { surface, surfaceContainerHigh } = theme
  const style = useAnimatedStyle(() => ({
    // Above the rows it passes, until it settles.
    zIndex: lift.get() > 0.01 ? 1 : 0,
    backgroundColor: interpolateColor(lift.get(), [0, 1], [surface, surfaceContainerHigh]),
    transform: [{ translateY: y.get() }, { scale: 1 + (LIFTED_SCALE - 1) * lift.get() }],
  }))

  return (
    <Animated.View style={[styles.row, { height }, style]}>
      <View style={styles.content}>{children}</View>
      <GestureDetector gesture={pan}>
        <View
          accessible
          accessibilityLabel={`Mover ${label}`}
          accessibilityValue={{ text: `${index + 1} de ${count}` }}
          accessibilityActions={[
            ...(index > 0 ? [{ name: 'up', label: 'Subir' }] : []),
            ...(index < count - 1 ? [{ name: 'down', label: 'Bajar' }] : []),
          ]}
          onAccessibilityAction={(event) => onStep(event.nativeEvent.actionName === 'up' ? -1 : 1)}
          style={styles.handle}
        >
          <Icon name="drag_handle" />
        </View>
      </GestureDetector>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center' },
  content: { flex: 1 },
  handle: { width: 48 + spacing.sm, height: '100%', alignItems: 'center', justifyContent: 'center' },
})
