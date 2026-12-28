import { usePanGesture } from 'react-native-gesture-handler'

/** Horizontal travel before the swipe claims the touch, and the distance or speed that counts as one. */
const SLOP = 16
const DISTANCE = 64
const VELOCITY = 500

/** A horizontal swipe over a list, to its neighbour: 1 is the next one, -1 the one before. Vertical drags stay with the list. */
export function useSideSwipe(onSwipe: (step: 1 | -1) => void) {
  return usePanGesture({
    runOnJS: true,
    activeOffsetX: [-SLOP, SLOP],
    failOffsetY: [-SLOP, SLOP],
    onDeactivate: (event) => {
      if (event.canceled) return
      if (event.translationX < -DISTANCE || event.velocityX < -VELOCITY) onSwipe(1)
      else if (event.translationX > DISTANCE || event.velocityX > VELOCITY) onSwipe(-1)
    },
  })
}
