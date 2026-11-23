/**
 * Colour themes. "system" follows the device between the classic dark and light; "brand" does the same with the
 * brand themes (navy = dark, sand = light). The others are fixed choices.
 */
export type ThemeChoice = 'system' | 'dark' | 'light' | 'brand' | 'navy' | 'sand'
export type ResolvedTheme = 'dark' | 'light' | 'navy' | 'sand'

/** Background colour per theme (browser bar, Android system bars). */
export const THEME_BG: Record<ResolvedTheme, string> = { dark: '#151312', light: '#f4f5f7', navy: '#121e2c', sand: '#d9d1c7' }

export function resolveTheme(choice: ThemeChoice | undefined, systemDark: boolean): ResolvedTheme {
  switch (choice ?? 'system') {
    case 'system':
      return systemDark ? 'dark' : 'light'
    case 'brand':
      return systemDark ? 'navy' : 'sand'
    default:
      return choice as ResolvedTheme
  }
}

export const isLightTheme = (t: ResolvedTheme) => t === 'light' || t === 'sand'

// ---------------------------------------------------------------- own colours (More → Appearance)

/** Colours the user can change: the action colour and the three macro colours. Calories stay neutral. */
export const COLOR_KEYS = ['accent', 'protein', 'fat', 'carbs'] as const
export type ColorKey = (typeof COLOR_KEYS)[number]
/** Own colours per theme (a colour that reads well on dark rarely does on light). Device-local; absent = defaults. */
export type CustomColors = Partial<Record<ResolvedTheme, Partial<Record<ColorKey, string>>>>

/**
 * Default colours of each theme, as in index.css (theme.test.ts keeps both equal): the picker's start value, the
 * background for the contrast hint and the surface the selection tint is mixed into.
 */
export const THEME_COLORS: Record<ResolvedTheme, Record<ColorKey | 'bg' | 'surface', string>> = {
  dark: { bg: '#151312', surface: '#1e1b19', accent: '#d6a8e4', protein: '#45b8ac', fat: '#7c9cf0', carbs: '#e3b341' },
  light: { bg: '#f4f5f7', surface: '#ffffff', accent: '#6a2f7a', protein: '#0f766e', fat: '#3b5fc4', carbs: '#8a6400' },
  navy: { bg: '#121e2c', surface: '#1b2a39', accent: '#d9b0e6', protein: '#5fbfb3', fat: '#8fa8ee', carbs: '#dcb556' },
  sand: { bg: '#d9d1c7', surface: '#f6f2ed', accent: '#55306b', protein: '#29615b', fat: '#3f62a6', carbs: '#755214' },
}

/** Text on a coloured fill: dark ink or white, whichever reads better. */
const INK = { dark: '#151312', light: '#ffffff' }

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** WCAG relative luminance of a `#rrggbb` colour. */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio of two `#rrggbb` colours (1 … 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Dark ink or white on `fill`, whichever has more contrast. */
export const onColor = (fill: string): string => (contrastRatio(fill, INK.dark) >= contrastRatio(fill, INK.light) ? INK.dark : INK.light)

/** `share` of `a` mixed into `b` (0 = b, 1 = a), as `#rrggbb`. */
export function mixHex(a: string, b: string, share: number): string {
  const [x, y] = [rgb(a), rgb(b)]
  return `#${x
    .map((c, i) => Math.round(c * share + y[i] * (1 - share)))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`
}

/** Share of the accent in the selection tint (matches the themes' own `select` within a few steps). */
const SELECT_SHARE = 0.16

/**
 * CSS custom properties for the own colours of `theme`: the colour itself plus what depends on it (text on it, the
 * selection tint for the accent). Invalid values are ignored, so a broken setting falls back to the theme.
 */
export function customColorVars(colors: CustomColors | undefined, theme: ResolvedTheme): Record<string, string> {
  const own = colors?.[theme] ?? {}
  const out: Record<string, string> = {}
  for (const key of COLOR_KEYS) {
    const value = own[key]
    if (!isHexColor(value)) continue
    const hex = value.toLowerCase()
    out[`--color-${key}`] = hex
    out[`--color-on-${key}`] = onColor(hex)
    if (key === 'accent') out['--color-select'] = mixHex(hex, THEME_COLORS[theme].surface, SELECT_SHARE)
  }
  return out
}

/** Every property `customColorVars` may set (to remove them again on reset or theme change). */
export const CUSTOM_COLOR_PROPS = [...COLOR_KEYS.flatMap((k) => [`--color-${k}`, `--color-on-${k}`]), '--color-select']
