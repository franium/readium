export const STARS = [1, 2, 3, 4, 5] as const

/** The smallest step of a rating, in stars. */
export const RATING_STEP = 0.25

/** What each rating says, from this many stars on. */
const LABELS: readonly (readonly [from: number, label: string])[] = [
  [5, 'Imprescindible'],
  [4.5, 'Me encantó'],
  [4, 'Me gustó mucho'],
  [3.5, 'Me gustó'],
  [3, 'Estuvo bien'],
  [2.5, 'Se deja leer'],
  [2, 'Esperaba más'],
  [1, 'No me gustó'],
  [0, 'No pude con él'],
]

/** The rating, in quarters of a star, under a touch at `x` on a row of stars `width` wide. Null past its start. */
export function ratingAt(x: number, width: number): number | null {
  if (width <= 0 || x <= 0) return null
  return Math.min(STARS.length, Math.ceil(((x / width) * STARS.length) / RATING_STEP) * RATING_STEP)
}

/** How much of a star is filled, from 0 to 1. */
export function starFill(rating: number | null, star: number): number {
  return Math.min(1, Math.max(0, (rating ?? 0) - (star - 1)))
}

/** "4,5" */
export const decimal = (value: number): string => String(value).replace('.', ',')

/** "5,0": always with its decimal, for figures that line up. */
export const tenths = (value: number): string => value.toFixed(1).replace('.', ',')

/** One rating among others: "5,0", "4,5", "4,25". Its quarters are not rounded away. */
export const ratingFigure = (rating: number): string => (Number.isInteger(rating * 2) ? tenths(rating) : decimal(rating))

/** "4,5 de 5" */
export const ratingText = (rating: number): string => `${decimal(rating)} de 5`

/** A rating in words. */
export const ratingLabel = (rating: number): string => LABELS.find(([from]) => rating >= from)?.[1] ?? ''

/** "4,5 · Me encantó", or how to rate when there is no rating. */
export function ratingCaption(rating: number | null): string {
  if (rating === null) return 'Toca o desliza para puntuar'
  return `${decimal(rating)} · ${ratingLabel(rating)}`
}
