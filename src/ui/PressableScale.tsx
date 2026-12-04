import type { ReactNode } from 'react'
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { haptic as hapticFeedback } from './haptics'
import { motion } from './theme'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  /** Scale while pressed; M3 Expressive press feedback squishes slightly. */
  pressedScale?: number
  rippleColor?: string
  haptic?: boolean
}

/** Pressable with Android ripple, a fast spatial spring squish and optional haptic tick. */
export function PressableScale({
  children,
  style,
  pressedScale = 0.96,
  rippleColor,
  haptic = false,
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}: Props) {
  const scale = useSharedValue(1)
  const reduceMotion = useReducedMotion()
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))

  return (
    <AnimatedPressable
      {...rest}
      android_ripple={rippleColor ? { color: rippleColor, foreground: true } : undefined}
      onPressIn={(event) => {
        if (!reduceMotion) scale.set(withSpring(pressedScale, motion.fastSpatial))
        onPressIn?.(event)
      }}
      onPressOut={(event) => {
        scale.set(withSpring(1, motion.fastSpatial))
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
