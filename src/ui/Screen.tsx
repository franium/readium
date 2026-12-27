import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from './Text'
import { MAX_BAR_TEXT_SCALE, motion, spacing, TOP_BAR_HEIGHT, useTheme } from './theme'

type ScreenScroll = {
  /** Space the header covers: scroll content pads by it and pulls itself up by it. */
  inset: number
  onScroll: ReturnType<typeof useAnimatedScrollHandler>
  /** Expands the bar again, for content replaced at its top (a new list). */
  reset: () => void
  scrollY: SharedValue<number>
}

const ScreenScrollContext = createContext<ScreenScroll | null>(null)

/** Scroll wiring for the content of a `Screen`: pass `onScroll`, and pad by `inset`. */
export function useScreenScroll(): ScreenScroll {
  const value = useContext(ScreenScrollContext)
  if (!value) throw new Error('useScreenScroll must be used inside a Screen')
  return value
}

type Props = {
  title?: ReactNode
  children: ReactNode
  trailing?: ReactNode
  /** Pinned under the title (tabs, a search bar): stays put when the title collapses. */
  below?: ReactNode
}

/**
 * Edge-to-edge screen with a compact top app bar: title and actions share one row, so the
 * content starts right below. The bar floats over the content and tints once it scrolls under.
 */
export function Screen({ title, children, trailing, below }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const [belowHeight, setBelowHeight] = useState(0)

  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const reset = useCallback(() => scrollY.set(withSpring(0, motion.defaultSpatial)), [scrollY])

  const headerHeight = insets.top + (title ? TOP_BAR_HEIGHT : 0) + belowHeight
  // Reanimated holds a view that is entering where it started, so content that came before `below` is
  // measured would stay under it.
  const measured = !below || belowHeight > 0
  const context = useMemo(
    () => ({ inset: headerHeight, onScroll, reset, scrollY }),
    [headerHeight, onScroll, reset, scrollY],
  )

  // The colour of the page all the way, scrolled or not: a bar that tints reads as a jump, more so at night.
  const bar = { backgroundColor: theme.surface }

  const onBelowLayout = (event: LayoutChangeEvent) => {
    const height = Math.round(event.nativeEvent.layout.height)
    setBelowHeight((current) => (current === height ? current : height))
  }

  return (
    <ScreenScrollContext.Provider value={context}>
      <View style={[styles.root, { backgroundColor: theme.surface }]}>
        <View style={[styles.flex, { paddingTop: headerHeight }]}>{measured ? children : null}</View>
        <Animated.View style={[styles.bar, { height: headerHeight }, bar]}>
          {title ? (
            <>
              <View style={[styles.title, { top: insets.top }]} pointerEvents="none">
                <Text
                  variant="headlineMedium"
                  emphasized
                  accessibilityRole="header"
                  numberOfLines={1}
                  maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
                >
                  {title}
                </Text>
              </View>
              <View style={[styles.actions, { top: insets.top }]}>{trailing}</View>
            </>
          ) : null}
          {below ? (
            <View onLayout={onBelowLayout} style={styles.below}>
              {below}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </ScreenScrollContext.Provider>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  title: {
    position: 'absolute',
    left: spacing.gutter,
    right: spacing.xxl * 3,
    height: TOP_BAR_HEIGHT,
    justifyContent: 'center',
  },
  actions: {
    position: 'absolute',
    // An icon button's own padding: its icon lands on the gutter.
    right: spacing.gutter - spacing.md,
    height: TOP_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  below: { position: 'absolute', left: 0, right: 0, bottom: 0 },
})
