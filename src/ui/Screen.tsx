import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  Extrapolation,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from './Text'
import { motion, spacing, typescale, useTheme } from './theme'

/** M3 medium flexible top app bar: 112dp expanded, collapsing to the 64dp small bar. */
const BAR = 64
const EXPANDED = 112
const COLLAPSE = EXPANDED - BAR
const TITLE_EXPANDED_TOP = BAR + 4
const TITLE_COLLAPSED_TOP = (BAR - typescale.titleLarge.lineHeight) / 2
const TITLE_SCALE = typescale.titleLarge.fontSize / typescale.headlineMedium.fontSize
/** Scroll past the collapse before the bar takes its scrolled-under container colour. */
const SCROLLED_UNDER = 12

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
  title?: string
  children: ReactNode
  trailing?: ReactNode
  /** Pinned under the title (tabs, a search bar): stays put when the title collapses. */
  below?: ReactNode
}

/**
 * Edge-to-edge screen with an M3 Expressive flexible top app bar. The bar floats over the
 * content and shrinks with the scroll, so the list below never re-lays out while it moves.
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

  const headerHeight = insets.top + (title ? EXPANDED : 0) + belowHeight
  const context = useMemo(
    () => ({ inset: headerHeight, onScroll, reset, scrollY }),
    [headerHeight, onScroll, reset, scrollY],
  )

  const bar = useAnimatedStyle(() => {
    const y = scrollY.get()
    return {
      height: headerHeight - (title ? interpolate(y, [0, COLLAPSE], [0, COLLAPSE], Extrapolation.CLAMP) : 0),
      backgroundColor: interpolateColor(
        y,
        [COLLAPSE, COLLAPSE + SCROLLED_UNDER],
        [theme.surface, theme.surfaceContainer],
      ),
    }
  })
  const titleStyle = useAnimatedStyle(() => {
    const progress = interpolate(scrollY.get(), [0, COLLAPSE], [0, 1], Extrapolation.CLAMP)
    return {
      transform: [
        { translateY: (TITLE_COLLAPSED_TOP - TITLE_EXPANDED_TOP) * progress },
        { scale: 1 + (TITLE_SCALE - 1) * progress },
      ],
    }
  })

  const onBelowLayout = (event: LayoutChangeEvent) => {
    const height = Math.round(event.nativeEvent.layout.height)
    setBelowHeight((current) => (current === height ? current : height))
  }

  return (
    <ScreenScrollContext.Provider value={context}>
      <View style={[styles.root, { backgroundColor: theme.surface }]}>
        <View style={[styles.flex, { paddingTop: headerHeight }]}>{children}</View>
        <Animated.View style={[styles.bar, bar]}>
          {title ? (
            <>
              <Animated.View
                style={[styles.title, { top: insets.top + TITLE_EXPANDED_TOP }, titleStyle]}
                pointerEvents="none"
              >
                <Text variant="headlineMedium" emphasized accessibilityRole="header" numberOfLines={1}>
                  {title}
                </Text>
              </Animated.View>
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
  title: { position: 'absolute', left: spacing.lg, right: spacing.lg, transformOrigin: 'left top' },
  actions: {
    position: 'absolute',
    right: spacing.xs,
    height: BAR,
    flexDirection: 'row',
    alignItems: 'center',
  },
  below: { position: 'absolute', left: 0, right: 0, bottom: 0 },
})
