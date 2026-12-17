import { useColorScheme } from 'react-native'
import { dark, light, type ColorRoles } from './palette'

/**
 * Readium tokens: the editorial palette on Material 3 roles, shapes and motion.
 */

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

/**
 * Manrope does the work (text, navigation, buttons, figures); Playfair Display speaks in titles,
 * and only from 22sp up, where its thin strokes hold. Android needs one family per weight.
 */
export const fontFamily = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  title: 'PlayfairDisplay_600SemiBold',
  titleBold: 'PlayfairDisplay_700Bold',
} as const

/** M3 type roles (sp; React Native text follows the system font size by default). */
export const typescale = {
  /** Figures, so it stays in Manrope. */
  displaySmall: { fontFamily: fontFamily.regular, fontSize: 36, lineHeight: 44 },
  // Playfair is 1.33em tall: a tighter line clips accents on Android.
  headlineMedium: { fontFamily: fontFamily.title, fontSize: 28, lineHeight: 38 },
  headlineSmall: { fontFamily: fontFamily.title, fontSize: 24, lineHeight: 32 },
  titleLarge: { fontFamily: fontFamily.title, fontSize: 22, lineHeight: 30 },
  titleMedium: { fontFamily: fontFamily.semiBold, fontSize: 16, lineHeight: 24 },
  titleSmall: { fontFamily: fontFamily.semiBold, fontSize: 14, lineHeight: 20 },
  bodyLarge: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 24 },
  bodyMedium: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20 },
  bodySmall: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  labelLarge: { fontFamily: fontFamily.semiBold, fontSize: 14, lineHeight: 20 },
  labelMedium: { fontFamily: fontFamily.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  labelSmall: { fontFamily: fontFamily.medium, fontSize: 11, lineHeight: 16, letterSpacing: 0.2 },
} as const

/** The heavier cut of a role's own face, for hero moments. */
export function emphasizedFamily(variant: TypeRole): string {
  return typescale[variant].fontFamily === fontFamily.title ? fontFamily.titleBold : fontFamily.bold
}

export type TypeRole = keyof typeof typescale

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
