/**
 * Readium's colours on Material 3 roles: "Paper & Ink" by day, "Midnight Library" by night.
 * Deep green leads, ochre tints the tonal surfaces and terracotta is the small editorial accent.
 * palette.test.ts holds every text pair to WCAG AA. The native calendar (plugins/with-material3-theme.js)
 * and the splash (app.json) repeat some of these values: keep them in sync.
 */

export type ColorRoles = {
  isDark: boolean
  primary: string
  onPrimary: string
  primaryContainer: string
  onPrimaryContainer: string
  secondaryContainer: string
  onSecondaryContainer: string
  /** Secondary buttons and the track of a progress bar. */
  tonal: string
  onTonal: string
  /** What sits inside a highlighted (`primaryContainer`) card: rows, tracks, quiet buttons. */
  inset: string
  tertiaryContainer: string
  onTertiaryContainer: string
  /** Terracotta: the period of the wordmark and the reader's own stars; at night, the streak too. */
  accent: string
  /** Gold: the crown of a masterpiece, and nothing else. */
  award: string
  onAward: string
  /** Round buttons over the blurred cover. */
  overImage: string
  surface: string
  surfaceContainerLowest: string
  surfaceContainerLow: string
  surfaceContainer: string
  surfaceContainerHigh: string
  surfaceContainerHighest: string
  onSurface: string
  onSurfaceVariant: string
  outline: string
  outlineVariant: string
  inverseSurface: string
  inverseOnSurface: string
  inversePrimary: string
  error: string
  scrim: string
  ripple: string
  rippleOnColor: string
}

export const light: ColorRoles = {
  isDark: false,
  primary: '#0D271C',
  onPrimary: '#FBF9F4',
  primaryContainer: '#DCE6DC',
  onPrimaryContainer: '#14291F',
  secondaryContainer: '#EFE2CD',
  onSecondaryContainer: '#3B2A17',
  tonal: '#EFE2CD',
  onTonal: '#3B2A17',
  inset: '#FBF9F4',
  tertiaryContainer: '#F0D8CF',
  onTertiaryContainer: '#45190D',
  accent: '#A23E18',
  award: '#D9A441',
  onAward: '#2E1F00',
  overImage: '#FFFEFB',
  surface: '#FBF9F4',
  surfaceContainerLowest: '#FFFEFB',
  surfaceContainerLow: '#F4F0E7',
  surfaceContainer: '#EEE9DE',
  surfaceContainerHigh: '#E8E2D5',
  surfaceContainerHighest: '#E0D9CA',
  onSurface: '#292B27',
  onSurfaceVariant: '#5A5A52',
  outline: '#7A786E',
  outlineVariant: '#D9D2C4',
  inverseSurface: '#2F332E',
  inverseOnSurface: '#F1EEE5',
  inversePrimary: '#A8C6AE',
  error: '#9F1239',
  scrim: 'rgba(0, 0, 0, 0.32)',
  ripple: 'rgba(41, 43, 39, 0.10)',
  rippleOnColor: 'rgba(255, 255, 255, 0.24)',
}

export const dark: ColorRoles = {
  isDark: true,
  primary: '#B0CDBD',
  onPrimary: '#1B352A',
  primaryContainer: '#233D31',
  onPrimaryContainer: '#D5EADD',
  secondaryContainer: '#40331F',
  onSecondaryContainer: '#EBD9BC',
  tonal: '#2A2A27',
  onTonal: '#E4E2DD',
  inset: '#2A2A27',
  tertiaryContainer: '#553428',
  onTertiaryContainer: '#F7DCD2',
  accent: '#E8906C',
  award: '#E0B252',
  onAward: '#2E1F00',
  overImage: 'rgba(27, 28, 25, 0.85)',
  surface: '#131411',
  surfaceContainerLowest: '#0E0F0C',
  surfaceContainerLow: '#1B1C19',
  surfaceContainer: '#1F201D',
  surfaceContainerHigh: '#2A2A27',
  surfaceContainerHighest: '#353531',
  onSurface: '#E4E2DD',
  onSurfaceVariant: '#C2C8C2',
  outline: '#8C928C',
  outlineVariant: 'rgba(66, 72, 68, 0.6)',
  inverseSurface: '#E4E2DD',
  inverseOnSurface: '#30312D',
  inversePrimary: '#0D271C',
  error: '#FFB4AB',
  scrim: 'rgba(0, 0, 0, 0.5)',
  ripple: 'rgba(228, 226, 221, 0.12)',
  rippleOnColor: 'rgba(0, 0, 0, 0.16)',
}

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))

/** How much of a card's own colour its tile takes. */
const TILE_TINT = 0.28

/** A quiet surface with a hint of a colour, that still reads with `onSurface` on it. */
export function tileColor(color: string, theme: ColorRoles): string {
  const base = channels(theme.surfaceContainerLow)
  return `#${channels(color).map((c, i) => Math.round(c * TILE_TINT + (base[i] ?? 0) * (1 - TILE_TINT)).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}
