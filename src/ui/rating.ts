export const STARS = [1, 2, 3, 4, 5] as const

const LABELS = ['No me gustó', 'Estuvo bien', 'Me gustó', 'Me encantó', 'Imprescindible'] as const

/** The rating, in half stars, under a touch at `x` on a row of stars `width` wide. Null past its start. */
export function ratingAt(x: number, width: number): number | null {
  if (width <= 0 || x <= 0) return null
  return Math.min(STARS.length, Math.ceil((x / width) * STARS.length * 2) / 2)
}

/** How much of a star is filled: 0, 0.5 or 1. */
export function starFill(rating: number | null, star: number): number {
  return Math.min(1, Math.max(0, (rating ?? 0) - (star - 1)))
}

/** "4,5" */
export const decimal = (value: number): string => String(value).replace('.', ',')

/** "5,0": always with its decimal, for figures that line up. */
export const tenths = (value: number): string => value.toFixed(1).replace('.', ',')

/** "4,5 de 5" */
export const ratingText = (rating: number): string => `${decimal(rating)} de 5`

/** "4,5 · Me encantó", or how to rate when there is no rating. */
export function ratingCaption(rating: number | null): string {
  if (rating === null) return 'Toca o desliza para puntuar'
  return `${decimal(rating)} · ${LABELS[Math.max(1, Math.floor(rating)) - 1]}`
}
