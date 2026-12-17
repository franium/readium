import { useColorScheme } from 'react-native'

/**
 * Material 3 Expressive tokens for Readium (Android 16 look), blue seed.
 * Mirrors the token approach of ../nutripets-mobile: tonal palette -> color roles -> components.
 */

export type ColorRoles = {
  isDark: boolean
  primary: string
  onPrimary: string
  primaryContainer: string
  onPrimaryContainer: string
  secondary: string
  secondaryContainer: string
  onSecondaryContainer: string
  tertiaryContainer: string
  onTertiaryContainer: string
  surface: string
  surfaceDim: string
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

const light: ColorRoles = {
  isDark: false,
  primary: '#005AC1',
  onPrimary: '#FFFFFF',
  primaryContainer: '#D8E2FF',
  onPrimaryContainer: '#001A41',
  secondary: '#565E71',
  secondaryContainer: '#DAE2F9',
  onSecondaryContainer: '#131C2B',
  tertiaryContainer: '#C7E7FF',
  onTertiaryContainer: '#001E2E',
  surface: '#F9F9FF',
  surfaceDim: '#D9D9E0',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F3F3FA',
  surfaceContainer: '#EDEDF4',
  surfaceContainerHigh: '#E7E8EE',
  surfaceContainerHighest: '#E2E2E9',
  onSurface: '#1A1B20',
  onSurfaceVariant: '#44474F',
  outline: '#74777F',
  outlineVariant: '#C4C6D0',
  inverseSurface: '#2F3036',
  inverseOnSurface: '#F0F0F7',
  inversePrimary: '#ADC6FF',
  error: '#BA1A1A',
  scrim: 'rgba(0, 0, 0, 0.32)',
  ripple: 'rgba(26, 27, 32, 0.10)',
  rippleOnColor: 'rgba(255, 255, 255, 0.24)',
}

const dark: ColorRoles = {
  isDark: true,
  primary: '#ADC6FF',
  onPrimary: '#002E69',
  primaryContainer: '#004494',
  onPrimaryContainer: '#D8E2FF',
  secondary: '#BEC6DC',
  secondaryContainer: '#3E4759',
  onSecondaryContainer: '#DAE2F9',
  tertiaryContainer: '#004C6C',
  onTertiaryContainer: '#C7E7FF',
  surface: '#111318',
  surfaceDim: '#111318',
  surfaceContainerLowest: '#0C0E13',
  surfaceContainerLow: '#191C20',
  surfaceContainer: '#1D2024',
  surfaceContainerHigh: '#282A2F',
  surfaceContainerHighest: '#33353A',
  onSurface: '#E2E2E9',
  onSurfaceVariant: '#C4C6D0',
  outline: '#8E9099',
  outlineVariant: '#44474F',
  inverseSurface: '#E2E2E9',
  inverseOnSurface: '#2F3036',
  inversePrimary: '#005AC1',
  error: '#FFB4AB',
  scrim: 'rgba(0, 0, 0, 0.5)',
  ripple: 'rgba(226, 226, 233, 0.12)',
  rippleOnColor: 'rgba(0, 0, 0, 0.16)',
}

export function useTheme(): ColorRoles {
  return useColorScheme() === 'dark' ? dark : light
}

/** M3 shape scale; `card` is the Android 16 grouped-list container corner. */
export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  card: 24,
  xl: 28,
  full: 9999,
} as const

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const

/** One 64dp row for every top app bar. */
export const TOP_BAR_HEIGHT = 64
/** Scroll this far before a top app bar takes its scrolled-under container colour. */
export const SCROLLED_UNDER = 12
/** Titles in fixed-height bars stop growing here; page content follows the system size freely. */
export const MAX_BAR_TEXT_SCALE = 1.5

/** Google Sans Flex: the Android 16 / M3 Expressive face. Android needs one family per weight. */
export const fontFamily = {
  regular: 'GoogleSansFlex_400Regular',
  medium: 'GoogleSansFlex_500Medium',
  semiBold: 'GoogleSansFlex_600SemiBold',
  bold: 'GoogleSansFlex_700Bold',
} as const

/** M3 type scale (sp; React Native text follows the system font size by default). */
export const typescale = {
  displaySmall: { fontFamily: fontFamily.regular, fontSize: 36, lineHeight: 44 },
  headlineLarge: { fontFamily: fontFamily.regular, fontSize: 32, lineHeight: 40 },
  headlineMedium: { fontFamily: fontFamily.regular, fontSize: 28, lineHeight: 36 },
  headlineSmall: { fontFamily: fontFamily.regular, fontSize: 24, lineHeight: 32 },
  titleLarge: { fontFamily: fontFamily.regular, fontSize: 22, lineHeight: 28 },
  titleMedium: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 24, letterSpacing: 0.15 },
  titleSmall: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  bodyLarge: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 24, letterSpacing: 0.5 },
  bodyMedium: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, letterSpacing: 0.25 },
  bodySmall: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
  labelLarge: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  labelMedium: { fontFamily: fontFamily.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.5 },
  labelSmall: { fontFamily: fontFamily.medium, fontSize: 11, lineHeight: 16, letterSpacing: 0.5 },
  /** Expressive emphasis: heavier display/headline for hero moments. */
  emphasized: { fontFamily: fontFamily.bold },
} as const

export type TypeRole = Exclude<keyof typeof typescale, 'emphasized'>

/** M3 Expressive motion springs (same values as nutripets-mobile `motion`). */
export const motion = {
  /** Ratio 0.6, stiffness 800: small components such as press feedback. */
  fastSpatial: { stiffness: 800, damping: 34, mass: 1 },
  /** Ratio 0.8, stiffness 380: larger moves such as sheets and expanding content. */
  defaultSpatial: { stiffness: 380, damping: 31, mass: 1 },
  /** Ratio 0.8, stiffness 200: full-screen moves such as a container transform. */
  slowSpatial: { stiffness: 200, damping: 23, mass: 1 },
  /** Ratio 1.0, stiffness 3800: quick shape and colour changes. */
  fastEffects: { stiffness: 3800, damping: 123, mass: 1 },
  /** Ratio 1.0, stiffness 1600: opacity and colour fades. */
  defaultEffects: { stiffness: 1600, damping: 80, mass: 1 },
} as const

export type Spring = (typeof motion)[keyof typeof motion]
