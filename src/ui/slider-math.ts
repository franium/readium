/** Whole value under a touch at `x` on a track `width` wide that spans 0..max. */
export function valueAtPosition(x: number, width: number, max: number): number {
  if (width <= 0) return 0
  return Math.round(Math.min(1, Math.max(0, x / width)) * max)
}
