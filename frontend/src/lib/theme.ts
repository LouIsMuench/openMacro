/**
 * Colour themes. "system" follows the device between the classic dark and light; "brand" does the same with the
 * brand themes (navy = dark, sand = light). The others are fixed choices.
 */
export type ThemeChoice = 'system' | 'dark' | 'light' | 'brand' | 'navy' | 'sand'
export type ResolvedTheme = 'dark' | 'light' | 'navy' | 'sand'

export const THEME_CHOICES: ThemeChoice[] = ['system', 'dark', 'light', 'brand', 'navy', 'sand']

/** Background colour per theme (browser bar, Android system bars). */
export const THEME_BG: Record<ResolvedTheme, string> = { dark: '#121212', light: '#f2f2f7', navy: '#121e2c', sand: '#d9d1c7' }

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
