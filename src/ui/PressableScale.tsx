import type { ReactNode } from 'react'
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { type AnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { haptic as hapticFeedback } from './haptics'
import { motion } from './theme'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  /** Scale while pressed; M3 Expressive press feedback squishes slightly. */
  pressedScale?: number
  /** For pills: the corner they square to while pressed, as M3 Expressive buttons do. */
  pressedRadius?: number
  layout?: AnimatedProps<PressableProps>['layout']
  rippleColor?: string
  haptic?: boolean
}

/** Pressable with Android ripple, a fast spatial spring squish (or shape morph) and optional haptic tick. */
export function PressableScale({
  children,
  style,
  pressedScale = 0.96,
  pressedRadius,
  rippleColor,
  haptic = false,
  onPressIn,
  onPressOut,
  onPress,
  onLayout,
  layout,
  ...rest
}: Props) {
  const scale = useSharedValue(1)
  const reduceMotion = useReducedMotion()
  const height = useSharedValue(0)
  const squared = useSharedValue(0)
  const animatedStyle = useAnimatedStyle(() => {
    const transform = [{ scale: scale.get() }]
    if (pressedRadius === undefined || height.get() === 0) return { transform }
    // From the real half height: a larger value is the same pill, but the morph would start late.
    const pill = height.get() / 2
    return { transform, borderRadius: pill + (pressedRadius - pill) * squared.get() }
  })

  return (
    <AnimatedPressable
      {...rest}
      layout={reduceMotion ? undefined : layout}
      android_ripple={rippleColor ? { color: rippleColor, foreground: true } : undefined}
      onLayout={(event) => {
        if (pressedRadius !== undefined) height.set(event.nativeEvent.layout.height)
        onLayout?.(event)
      }}
      onPressIn={(event) => {
        if (!reduceMotion) {
          scale.set(withSpring(pressedScale, motion.fastSpatial))
          squared.set(withSpring(1, motion.fastEffects))
        }
        onPressIn?.(event)
      }}
      onPressOut={(event) => {
        scale.set(withSpring(1, motion.fastSpatial))
        squared.set(withSpring(0, motion.defaultEffects))
        onPressOut?.(event)
      }}
      onPress={(event) => {
        if (haptic) hapticFeedback.tap()
        onPress?.(event)
      }}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  )
}
