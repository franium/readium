import type { Animated } from 'react-native'

type Point = readonly [number, number]
type Segment = readonly [Point, Point, Point, Point]

// m3_sys_motion_easing_emphasized (MDC-Android): two cubic segments,
// path(M 0,0 C 0.05,0 0.133333,0.06 0.166666,0.4 C 0.208333,0.82 0.25,1 1,1).
const EMPHASIZED: readonly Segment[] = [
  [[0, 0], [0.05, 0], [0.133333, 0.06], [0.166666, 0.4]],
  [[0.166666, 0.4], [0.208333, 0.82], [0.25, 1], [1, 1]],
]

function cubic(a: number, b: number, c: number, d: number, t: number): number {
  const u = 1 - t
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
}

/** M3 emphasized easing. Both segments grow monotonically in x, so bisection finds the curve parameter. */
export function emphasizedEasing(x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const [first, second] = EMPHASIZED as readonly [Segment, Segment]
  const [p0, p1, p2, p3] = x < second[0][0] ? first : second
  let low = 0
  let high = 1
  for (let i = 0; i < 24; i += 1) {
    const mid = (low + high) / 2
    if (cubic(p0[0], p1[0], p2[0], p3[0], mid) < x) low = mid
    else high = mid
  }
  return cubic(p0[1], p1[1], p2[1], p3[1], (low + high) / 2)
}

/** Material fade through (MaterialFadeThrough): motionDurationLong1 (450ms) on the emphasized easing. */
export const FADE_THROUGH_SPEC = {
  animation: 'timing',
  config: { duration: 450, easing: emphasizedEasing },
} as const

/**
 * Fade through for tab scenes. The tab interpolator only sees each scene's progress (0 focused,
 * ±1 away by position), so it cannot tell the incoming tab from the outgoing one. Material's
 * 35%/65% split is therefore made symmetric: the old tab is gone at the midpoint, where the new one
 * starts to appear. The incoming 0.92 scale is left out because it would also shrink the outgoing tab.
 */
export function forFadeThrough({ current }: { current: { progress: Animated.Value } }) {
  return {
    sceneStyle: {
      opacity: current.progress.interpolate({
        inputRange: [-1, -0.5, 0, 0.5, 1],
        outputRange: [0, 0, 1, 0, 0],
      }),
    },
  }
}
