import type { EntryExitAnimationFunction } from 'react-native-reanimated'
import { withDelay, withSpring } from 'react-native-reanimated'
import { motion, type Spring } from './theme'

const ENTER_RISE = 24

/**
 * M3 Expressive enter for content appearing in place: position rides the default spatial spring
 * (slight overshoot) while opacity rides the default effects spring (never bounces).
 */
export function enterUp(delay = 0): EntryExitAnimationFunction {
  return () => {
    'worklet'
    return {
      initialValues: { opacity: 0, transform: [{ translateY: ENTER_RISE }] },
      animations: {
        opacity: withDelay(delay, withSpring(1, motion.defaultEffects)),
        transform: [{ translateY: withDelay(delay, withSpring(0, motion.defaultSpatial)) }],
      },
    }
  }
}

const SHARED_AXIS_SLIDE = 30

/** Material shared axis X: content replacing a sibling slides in from the side the user moves towards. */
export function enterFromSide(direction: 'forward' | 'back'): EntryExitAnimationFunction {
  const from = direction === 'forward' ? SHARED_AXIS_SLIDE : -SHARED_AXIS_SLIDE
  return () => {
    'worklet'
    return {
      initialValues: { opacity: 0, transform: [{ translateX: from }] },
      animations: {
        opacity: withSpring(1, motion.defaultEffects),
        transform: [{ translateX: withSpring(0, motion.defaultSpatial) }],
      },
    }
  }
}

export function fadeIn(spring: Spring = motion.defaultEffects): EntryExitAnimationFunction {
  return () => {
    'worklet'
    return { initialValues: { opacity: 0 }, animations: { opacity: withSpring(1, spring) } }
  }
}

export function fadeOut(spring: Spring = motion.defaultEffects): EntryExitAnimationFunction {
  return () => {
    'worklet'
    return { initialValues: { opacity: 1 }, animations: { opacity: withSpring(0, spring) } }
  }
}

/** Overshoot per unit of start velocity for an underdamped spring starting at rest on its target. */
function peakPerVelocity({ stiffness, damping, mass }: Spring): number {
  const omega0 = Math.sqrt(stiffness / mass)
  const zeta = damping / (2 * Math.sqrt(stiffness * mass))
  const omegaD = omega0 * Math.sqrt(1 - zeta * zeta)
  const peakAt = Math.atan(omegaD / (zeta * omega0)) / omegaD
  return (Math.exp(-zeta * omega0 * peakAt) * Math.sin(omegaD * peakAt)) / omegaD
}

const FAST_SPATIAL_PEAK = peakPerVelocity(motion.fastSpatial)

/** Scale pulse for a value resting at 1: peaks at `1 + overshoot` and settles with the token's bounce. */
export function scalePulse(overshoot: number): number {
  'worklet'
  return withSpring(1, { ...motion.fastSpatial, velocity: overshoot / FAST_SPATIAL_PEAK })
}
