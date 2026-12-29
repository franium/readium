import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CARD_COLORS } from '../library/cards.ts'
import { dark, light, tileColor, type ColorRoles } from './palette.ts'

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** How far apart two colours look: their distance in OKLab, times 100. */
function difference(a: string, b: string): number {
  const [x, y] = [a, b].map((hex) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
      const channel = parseInt(hex.slice(at, at + 2), 16) / 255
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ]
  }) as [number[], number[]]
  return 100 * Math.hypot(...x.map((value, i) => value - (y[i] ?? 0)))
}

type Role = Exclude<keyof ColorRoles, 'isDark'>

const PAGE: Role[] = ['surface', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh']

/** [foreground, backgrounds it is drawn on, minimum WCAG AA ratio]. */
const PAIRS: [Role, Role[], number][] = [
  ['onSurface', [...PAGE, 'surfaceContainerHighest'], 4.5],
  ['onSurfaceVariant', [...PAGE, 'surfaceContainerHighest'], 4.5],
  ['primary', PAGE, 4.5],
  ['error', PAGE, 4.5],
  ['onPrimary', ['primary'], 4.5],
  ['primary', ['primaryContainer'], 4.5],
  ['onPrimaryContainer', ['primaryContainer'], 4.5],
  ['onSecondaryContainer', ['secondaryContainer'], 4.5],
  ['primary', ['secondaryContainer'], 4.5],
  ['onTonal', ['tonal'], 4.5],
  ['onSurface', ['inset'], 4.5],
  ['onSurfaceVariant', ['inset'], 4.5],
  ['primary', ['inset'], 4.5],
  ['onTertiaryContainer', ['tertiaryContainer'], 4.5],
  ['primary', ['tertiaryContainer'], 4.5],
  ['inverseOnSurface', ['inverseSurface'], 4.5],
  ['inversePrimary', ['inverseSurface'], 4.5],
  ['onAward', ['award'], 4.5],
  ['outline', PAGE, 3],
  ['accent', [...PAGE, 'tertiaryContainer'], 3],
]

describe('palette', () => {
  for (const [name, theme] of Object.entries({ light, dark })) {
    it(`meets WCAG AA contrast in the ${name} theme`, () => {
      const failures = PAIRS.flatMap(([fg, backgrounds, minimum]) =>
        backgrounds
          .map((bg) => ({ pair: `${fg} on ${bg}`, ratio: contrast(theme[fg], theme[bg]), minimum }))
          .filter(({ ratio }) => ratio < minimum)
          .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)} < ${minimum}`),
      )
      assert.deepEqual(failures, [])
    })
    it(`reads on every tile in the ${name} theme`, () => {
      const failures = CARD_COLORS.filter(({ value }) => contrast(theme.onSurface, tileColor(value, theme)) < 4.5)
      assert.deepEqual(failures, [])
    })
  }
  it('keeps the terracotta apart from the errors in both themes', () => {
    for (const theme of [light, dark]) assert.ok(difference(theme.accent, theme.error) >= 8)
  })
  it('keeps a chip visible on a highlighted card of the dark theme', () => {
    assert.ok(difference(dark.secondaryContainer, dark.primaryContainer) >= 5)
  })
})
