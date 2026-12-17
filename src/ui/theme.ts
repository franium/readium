import { useColorScheme, type TextStyle } from 'react-native'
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
  /** The side margin of every screen, and the space above its content. */
  gutter: 20,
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
 * Commissioner does the work (text, navigation, buttons); Crimson Pro speaks in titles and figures.
 * Figures cannot be in Commissioner: it has no tabular numerals. Android needs one family per weight.
 */
export const fontFamily = {
  regular: 'Commissioner_400Regular',
  medium: 'Commissioner_500Medium',
  semiBold: 'Commissioner_600SemiBold',
  bold: 'Commissioner_700Bold',
  title: 'CrimsonPro_600SemiBold',
  titleBold: 'CrimsonPro_700Bold',
} as const

/** Digits of one width, so a figure does not shift when it changes. For the Crimson Pro roles. */
export const tabular: TextStyle = { fontVariant: ['lining-nums', 'tabular-nums'] }

/** M3 type roles (sp; React Native text follows the system font size by default). */
export const typescale = {
  // Crimson Pro is small on its body: each role is a step above its M3 size to look the same.
  displayMedium: { ...tabular, fontFamily: fontFamily.titleBold, fontSize: 52, lineHeight: 58 },
  headlineMedium: { fontFamily: fontFamily.title, fontSize: 32, lineHeight: 38 },
  headlineSmall: { fontFamily: fontFamily.title, fontSize: 28, lineHeight: 33 },
  titleLarge: { fontFamily: fontFamily.title, fontSize: 24, lineHeight: 30 },
  /** Figures inside a line or a label; larger ones take a headline role. */
  figure: { ...tabular, fontFamily: fontFamily.title, fontSize: 17, lineHeight: 22 },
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
