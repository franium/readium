import type { ComponentProps } from 'react'
import Animated, { useReducedMotion } from 'react-native-reanimated'

/**
 * A view that enters, leaves or moves with an animation. With Android's "Remove animations" it is
 * simply there: an enter that ends on its first frame can leave the view as it started, invisible.
 */
export function Appear({ entering, exiting, layout, ...props }: ComponentProps<typeof Animated.View>) {
  const still = useReducedMotion()
  return (
    <Animated.View
      entering={still ? undefined : entering}
      exiting={still ? undefined : exiting}
      layout={still ? undefined : layout}
      {...props}
    />
  )
}
