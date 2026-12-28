import { usePanGesture } from 'react-native-gesture-handler'

/** Horizontal travel before the swipe claims the touch, and the distance or speed that counts as one. */
const SLOP = 16
const DISTANCE = 64
const VELOCITY = 500

type Drag = { translationX: number; velocityX: number }

/** Where a sideways drag goes when it ends: 1 is the next page, -1 the one before, 0 none. */
export function swipeStep({ translationX, velocityX }: Drag): 1 | -1 | 0 {
  'worklet'
  if (translationX < -DISTANCE || velocityX < -VELOCITY) return 1
  return translationX > DISTANCE || velocityX > VELOCITY ? -1 : 0
}

/** A horizontal swipe over a list, to its neighbour: 1 is the next one, -1 the one before. Vertical drags stay with the list. */
export function useSideSwipe(onSwipe: (step: 1 | -1) => void) {
  return usePanGesture({
    runOnJS: true,
    activeOffsetX: [-SLOP, SLOP],
    failOffsetY: [-SLOP, SLOP],
    onDeactivate: (event) => {
      if (event.canceled) return
      const step = swipeStep(event)
      if (step !== 0) onSwipe(step)
    },
  })
}
