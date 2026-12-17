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
  tertiaryContainer: string
  onTertiaryContainer: string
  /** Terracotta: the period of the wordmark and the reader's own stars. Too light for text. */
  accent: string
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
  primary: '#315345',
  onPrimary: '#F6F3EC',
  primaryContainer: '#D6E0D3',
  onPrimaryContainer: '#14291F',
  secondaryContainer: '#E6D3B8',
  onSecondaryContainer: '#3B2A17',
  tertiaryContainer: '#F0D8CF',
  onTertiaryContainer: '#45190D',
  accent: '#A96855',
  surface: '#F6F3EC',
  surfaceContainerLowest: '#FFFDF8',
  surfaceContainerLow: '#EFEAE0',
  surfaceContainer: '#E9E3D8',
  surfaceContainerHigh: '#E2DBCE',
  surfaceContainerHighest: '#DBD3C4',
  onSurface: '#292B27',
  onSurfaceVariant: '#5A5A52',
  outline: '#7A786E',
  outlineVariant: '#CDC5B6',
  inverseSurface: '#2F332E',
  inverseOnSurface: '#F1EEE5',
  inversePrimary: '#A8C6AE',
  error: '#A3211B',
  scrim: 'rgba(0, 0, 0, 0.32)',
  ripple: 'rgba(41, 43, 39, 0.10)',
  rippleOnColor: 'rgba(255, 255, 255, 0.24)',
}

export const dark: ColorRoles = {
  isDark: true,
  primary: '#A8C6AE',
  onPrimary: '#173225',
  primaryContainer: '#2B4437',
  onPrimaryContainer: '#D6E6D7',
  secondaryContainer: '#4A3E2D',
  onSecondaryContainer: '#F0DFC6',
  tertiaryContainer: '#553428',
  onTertiaryContainer: '#F7DCD2',
  accent: '#CE927D',
  surface: '#151B18',
  surfaceContainerLowest: '#0F1412',
  surfaceContainerLow: '#1B231F',
  surfaceContainer: '#202A24',
  surfaceContainerHigh: '#2A352E',
  surfaceContainerHighest: '#344038',
  onSurface: '#EAE6DC',
  onSurfaceVariant: '#A9ADA6',
  outline: '#868C84',
  outlineVariant: '#3F4A43',
  inverseSurface: '#EAE6DC',
  inverseOnSurface: '#2C302C',
  inversePrimary: '#315345',
  error: '#FFB4AB',
  scrim: 'rgba(0, 0, 0, 0.5)',
  ripple: 'rgba(234, 230, 220, 0.12)',
  rippleOnColor: 'rgba(0, 0, 0, 0.16)',
}
