import { decode } from 'jpeg-js'

/** Colours out of a cover: its strongest hue, at fixed depths, so that text always reads on them. */

type Rgb = readonly [number, number, number]

const toLinear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)

/** The pixels of a JPEG, each channel from 0 to 1. Meant for a tiny copy of the cover: it is read in JavaScript. */
export function jpegPixels(bytes: Uint8Array): Rgb[] {
  const { data, width, height } = decode(bytes, { useTArray: true, formatAsRGBA: false })
  const at = (index: number) => (data[index] ?? 0) / 255
  return Array.from({ length: width * height }, (_, pixel) => [at(pixel * 3), at(pixel * 3 + 1), at(pixel * 3 + 2)] as const)
}

/** Hue in turns and saturation, from 0 to 1, with how much the pixel looks coloured. */
function colourOf([r, g, b]: Rgb): { hue: number; saturation: number; chroma: number } {
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  const chroma = max - min
  if (chroma === 0) return { hue: 0, saturation: 0, chroma }
  const sector = max === r ? (g - b) / chroma + 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
  return { hue: (sector % 6) / 6, saturation: chroma / (1 - Math.abs(max + min - 1)), chroma }
}

const luminance = ([r, g, b]: Rgb) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)

function fromHsl(hue: number, saturation: number, lightness: number): Rgb {
  const channel = (offset: number) => {
    const k = (offset + hue * 12) % 12
    return lightness - saturation * Math.min(lightness, 1 - lightness) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [channel(0), channel(8), channel(4)]
}

/** The hue at a given luminance: the same lightness is far brighter in yellow than in blue. */
function tone(hue: number, saturation: number, target: number): string {
  let [low, high] = [0, 1]
  for (let i = 0; i < 20; i += 1) {
    const middle = (low + high) / 2
    if (luminance(fromHsl(hue, saturation, middle)) < target) low = middle
    else high = middle
  }
  return `#${fromHsl(hue, saturation, low).map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

const HUES = 12
/** Under this the cover is grey to the eye, and any hue would be invented. */
const MIN_CHROMA = 0.05
const MAX_SATURATION = 0.65

/** The hue that weighs the most in some pixels, and how vivid it is: not at all on a grey cover. */
function strongest(pixels: readonly Rgb[]): { hue: number; saturation: number } {
  const colours = pixels.map(colourOf)
  const grey = colours.reduce((sum, c) => sum + c.chroma, 0) / colours.length < MIN_CHROMA
  // The hue that weighs the most, not the average: red and green would give brown.
  const weights = Array.from({ length: HUES }, () => 0)
  for (const { hue, chroma } of colours) {
    const at = Math.floor(hue * HUES) % HUES
    weights[at] = (weights[at] ?? 0) + chroma
  }
  const best = (weights.indexOf(Math.max(...weights)) + 0.5) / HUES
  const near = colours.filter(({ hue }) => Math.abs(((hue - best + 1.5) % 1) - 0.5) <= 1 / HUES)
  const total = near.reduce((sum, c) => sum + c.chroma, 0) || 1
  // Around the best one, so that reds on both sides of zero do not cancel out.
  const hue = (best + near.reduce((sum, c) => sum + (((c.hue - best + 1.5) % 1) - 0.5) * c.chroma, 0) / total + 1) % 1
  const saturation = grey ? 0 : Math.min(MAX_SATURATION, near.reduce((sum, c) => sum + c.saturation * c.chroma, 0) / total)
  return { hue, saturation }
}

/** The widget's: white text on a deep tone. */
export type Tint = { surface: string; muted: string; track: string; button: string; onButton: string }

/** Null without pixels to look at. */
export function tintOf(pixels: readonly Rgb[]): Tint | null {
  if (pixels.length === 0) return null
  const { hue, saturation } = strongest(pixels)
  return {
    surface: tone(hue, saturation, 0.05),
    muted: tone(hue, saturation * 0.4, 0.62),
    track: tone(hue, saturation, 0.11),
    button: tone(hue, saturation * 0.6, 0.66),
    onButton: tone(hue, saturation, 0.025),
  }
}

type Pill = { background: string; ink: string }
/** For small pills over the page, by day and by night. */
export type PillTint = { light: Pill; dark: Pill }

/** Quiet tones that do not compete with the title; null when the cover has no colour to give. */
export function pillTintOf(pixels: readonly Rgb[]): PillTint | null {
  if (pixels.length === 0) return null
  const { hue, saturation } = strongest(pixels)
  if (saturation === 0) return null
  return {
    light: { background: tone(hue, saturation, 0.7), ink: tone(hue, saturation, 0.05) },
    dark: { background: tone(hue, saturation * 0.8, 0.045), ink: tone(hue, saturation * 0.6, 0.62) },
  }
}
