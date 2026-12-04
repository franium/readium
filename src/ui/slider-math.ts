/** Whole value under a touch at `x` on a track `width` wide that spans 0..max. */
export function valueAtPosition(x: number, width: number, max: number): number {
  if (width <= 0) return 0
  return Math.round(Math.min(1, Math.max(0, x / width)) * max)
}

/**
 * SVG path of a wave `length` long centred on `midY`: alternating half-wave quadratic curves of
 * the given amplitude, as in the Material 3 Expressive wavy progress indicator.
 */
export function wavePath(length: number, wavelength: number, amplitude: number, midY: number): string {
  const half = wavelength / 2
  let d = `M0 ${midY}`
  for (let i = 0, x = 0; x < length; i += 1, x += half) {
    const peak = i % 2 === 0 ? midY - amplitude : midY + amplitude
    d += ` Q${x + half / 2} ${peak} ${x + half} ${midY}`
  }
  return d
}
