import { Image } from 'expo-image'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Rect as SvgRect, Stop } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { Cover } from '@/ui/Cover'
import { takeCoverLaunch, type Rect } from '@/ui/cover-flight'
import { motion, radius, TOP_BAR_HEIGHT, useTheme } from '@/ui/theme'
import { largeCoverUrl, type BookInfo } from './book'
import { MasterpieceBadge } from './MasterpieceBadge'

export const HERO_COVER_WIDTH = 168
const HERO_COVER_HEIGHT = HERO_COVER_WIDTH * 1.5
/** Room the transparent top app bar takes above the cover. */
export const HERO_BAR = TOP_BAR_HEIGHT
/** How far the tonal backdrop reaches below the bar: past the cover's middle, short of the title. */
const BACKDROP_BELOW_BAR = 208

/** The cover lags behind the page by less than its gap to the title, so it never covers it. */
const MAX_COVER_DRIFT = 12

type Flight = { from: Rect; to: Rect }

type Props = { info: BookInfo; masterpiece: boolean; scrollY: SharedValue<number> }

/**
 * The cover on a tonal backdrop made from itself. Opened from a cover on screen, the cover
 * flies from there into place (M3 container transform); the backdrop drifts slower than the
 * page as it scrolls.
 */
export function BookHero({ info, masterpiece, scrollY }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotion()
  // Read once: a re-render must not fly the cover again.
  const [launch] = useState(() => takeCoverLaunch(info.id))
  const [flight, setFlight] = useState<Flight | null>(null)
  const [landed, setLanded] = useState(!launch || reduceMotion)
  const progress = useSharedValue(0)
  const containerRef = useRef<ComponentRef<typeof View>>(null)
  const coverRef = useRef<ComponentRef<typeof View>>(null)
  const uri = largeCoverUrl(info.coverUrl)
  const backdropHeight = insets.top + HERO_BAR + BACKDROP_BELOW_BAR

  const measureTarget = () => {
    if (landed || flight || !launch) return
    containerRef.current?.measureInWindow((cx, cy) =>
      coverRef.current?.measureInWindow((x, y, width, height) => {
        if (width === 0) return setLanded(true)
        setFlight({
          from: { ...launch.rect, x: launch.rect.x - cx, y: launch.rect.y - cy },
          to: { x: x - cx, y: y - cy, width, height },
        })
      }),
    )
  }

  useEffect(() => {
    if (!flight) return
    progress.set(
      withSpring(1, motion.slowSpatial, (finished) => {
        if (finished) scheduleOnRN(setLanded, true)
      }),
    )
  }, [flight, progress])

  const backdrop = useAnimatedStyle(() => {
    const y = scrollY.get()
    return {
      opacity: interpolate(y, [0, backdropHeight * 0.8], [1, 0], Extrapolation.CLAMP),
      // Slower than the page while scrolling; stretches when pulled past the top.
      transform: [{ translateY: y > 0 ? y * 0.5 : y }, { scale: y < 0 ? 1 - y / backdropHeight : 1 }],
    }
  })
  const coverDrift = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.min(Math.max(0, scrollY.get()) * 0.18, MAX_COVER_DRIFT) }],
  }))
  const flying = useAnimatedStyle(() => {
    if (!flight) return { opacity: 0 }
    const p = progress.get()
    const { from, to } = flight
    const startScale = from.width / to.width
    return {
      opacity: 1,
      transform: [
        { translateX: from.x + (to.x - from.x) * p },
        { translateY: from.y + (to.y - from.y) * p },
        { scale: startScale + (1 - startScale) * p },
      ],
    }
  })

  return (
    <View ref={containerRef} collapsable={false} style={[styles.root, { paddingTop: insets.top + HERO_BAR }]}>
      <Animated.View
        pointerEvents="none"
        // Android fades each child on its own otherwise, and the image shows through the gradient.
        needsOffscreenAlphaCompositing
        style={[styles.backdrop, { height: backdropHeight, backgroundColor: uri ? theme.surface : theme.primaryContainer }, backdrop]}
      >
        {uri ? (
          <Image source={{ uri }} blurRadius={40} contentFit="cover" transition={160} style={[StyleSheet.absoluteFill, styles.tint, { opacity: theme.isDark ? 0.35 : 0.3 }]} />
        ) : null}
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 1 1">
          <Defs>
            <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={theme.surface} stopOpacity={theme.isDark ? 0.3 : 0} />
              <Stop offset="0.5" stopColor={theme.surface} stopOpacity={theme.isDark ? 0.75 : 0.5} />
              <Stop offset="1" stopColor={theme.surface} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <SvgRect x="0" y="0" width="1" height="1" fill="url(#fade)" />
        </Svg>
      </Animated.View>

      <Animated.View style={coverDrift}>
        <View ref={coverRef} collapsable={false} onLayout={measureTarget} style={{ opacity: landed ? 1 : 0 }}>
          <Cover uri={uri} fallbackUri={info.coverUrl} title={info.title} width={HERO_COVER_WIDTH} style={styles.cover} />
          {masterpiece ? <MasterpieceBadge size={44} /> : null}
        </View>
      </Animated.View>

      {flight && !landed ? (
        <Animated.View pointerEvents="none" style={[styles.flier, { backgroundColor: theme.primaryContainer }, flying]}>
          <Image
            source={{ uri: uri ?? undefined }}
            placeholder={{ uri: launch?.uri ?? undefined }}
            contentFit="cover"
            // The default, scale-down, shows the thumbnail at its own small size in the middle.
            placeholderContentFit="cover"
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { alignItems: 'center' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  // Scaled past its edges, where the blur fades out.
  tint: { transform: [{ scale: 1.25 }] },
  cover: { boxShadow: '0px 12px 32px rgba(41, 43, 39, 0.28)' },
  flier: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: HERO_COVER_WIDTH,
    height: HERO_COVER_HEIGHT,
    borderRadius: radius.lg,
    overflow: 'hidden',
    transformOrigin: 'left top',
    boxShadow: '0px 12px 32px rgba(41, 43, 39, 0.28)',
  },
})
