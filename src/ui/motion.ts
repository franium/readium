import type { EntryExitAnimationFunction } from 'react-native-reanimated'
import { Easing, LinearTransition, withDelay, withSpring } from 'react-native-reanimated'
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

/** A bar docked at the bottom leaves the way it came. */
export function exitDown(): EntryExitAnimationFunction {
  return () => {
    'worklet'
    return {
      initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
      animations: {
        opacity: withSpring(0, motion.defaultEffects),
        transform: [{ translateY: withSpring(ENTER_RISE, motion.defaultSpatial) }],
      },
    }
  }
}

const POPUP_CLOSED_SCALE = 0.8

/** Compose menus: they scale from their anchor (set `transformOrigin`) and fade without bounce. */
export const popupEnter: EntryExitAnimationFunction = () => {
  'worklet'
  return {
    initialValues: { opacity: 0, transform: [{ scale: POPUP_CLOSED_SCALE }] },
    animations: {
      opacity: withSpring(1, motion.fastEffects),
      transform: [{ scale: withSpring(1, motion.fastSpatial) }],
    },
  }
}

export const popupExit: EntryExitAnimationFunction = () => {
  'worklet'
  return {
    initialValues: { opacity: 1, transform: [{ scale: 1 }] },
    animations: {
      opacity: withSpring(0, motion.fastEffects),
      transform: [{ scale: withSpring(POPUP_CLOSED_SCALE, motion.fastSpatial) }],
    },
  }
}

/** A mark that pops in, such as a tick. */
export const popIn: EntryExitAnimationFunction = () => {
  'worklet'
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.4 }] },
    animations: {
      opacity: withSpring(1, motion.fastEffects),
      transform: [{ scale: withSpring(1, motion.fastSpatial) }],
    },
  }
}

/** Android's own dialog window: up 20dp while it fades in, 10dp more while it fades out. */
export const DIALOG_FROM_Y = 20
export const DIALOG_TO_Y = -10
/** How far below its place a bottom sheet starts and ends. */
export const SHEET_Y = 240
export const DIALOG_ENTER = { duration: 220, easing: Easing.bezier(0.2, 0, 0, 1) }
export const DIALOG_EXIT = { duration: 150, easing: Easing.bezier(0.3, 0, 1, 1) }

/** For siblings that make room or close a gap: they glide to their new place. */
export const reflow = LinearTransition.springify()
  .stiffness(motion.defaultSpatial.stiffness)
  .damping(motion.defaultSpatial.damping)
  .mass(motion.defaultSpatial.mass)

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
