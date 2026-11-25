import {
  createThemes,
  DEFAULT_PALETTE,
  DEFAULT_SUBDUED_PALETTE,
} from '@bsky.app/alf'

// Viskoe brand: "Airy Daylight + Soft Violet"
// Violet primary scale (accent #7C3AED, plum #4C1D95)
const VISKOE_PRIMARY = {
  primary_25: '#FAF8FF',
  primary_50: '#F5F3FF',
  primary_100: '#EDE9FE',
  primary_200: '#DDD6FE',
  primary_300: '#C4B5FD',
  primary_400: '#A78BFA',
  primary_500: '#7C3AED',
  primary_600: '#6D28D9',
  primary_700: '#5B21B6',
  primary_800: '#4C1D95',
  primary_900: '#3B1577',
  primary_950: '#2E1065',
  primary_975: '#1E0A45',
}

// Crisp off-white surfaces and cool-gray hairlines (light theme)
const VISKOE_SURFACES = {
  contrast_0: '#FAFAFC',
  contrast_25: '#F6F7FA',
  contrast_50: '#F1F2F6',
  contrast_100: '#ECEEF2',
}

const DEFAULT_THEMES = createThemes({
  defaultPalette: {...DEFAULT_PALETTE, ...VISKOE_SURFACES, ...VISKOE_PRIMARY},
  subduedPalette: {...DEFAULT_SUBDUED_PALETTE, ...VISKOE_PRIMARY},
})

export const themes = {
  lightPalette: DEFAULT_THEMES.light.palette,
  darkPalette: DEFAULT_THEMES.dark.palette,
  dimPalette: DEFAULT_THEMES.dim.palette,
  light: DEFAULT_THEMES.light,
  dark: DEFAULT_THEMES.dark,
  dim: DEFAULT_THEMES.dim,
}

/**
 * @deprecated use ALF and access palette from `useTheme()`
 */
export const lightPalette = DEFAULT_THEMES.light.palette
/**
 * @deprecated use ALF and access palette from `useTheme()`
 */
export const darkPalette = DEFAULT_THEMES.dark.palette
/**
 * @deprecated use ALF and access palette from `useTheme()`
 */
export const dimPalette = DEFAULT_THEMES.dim.palette
/**
 * @deprecated use ALF and access theme from `useTheme()`
 */
export const light = DEFAULT_THEMES.light
/**
 * @deprecated use ALF and access theme from `useTheme()`
 */
export const dark = DEFAULT_THEMES.dark
/**
 * @deprecated use ALF and access theme from `useTheme()`
 */
export const dim = DEFAULT_THEMES.dim
