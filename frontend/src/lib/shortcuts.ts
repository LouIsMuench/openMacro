/**
 * App shortcuts (long press on the Android app icon) open `openmacro://log/<action>`.
 * Pure part: which action a URL asks for. The platform layer listens for the URLs, the store opens the screen.
 */
export type ShortcutAction = 'weight' | 'scan' | 'search' | 'quick'

const ACTIONS: readonly ShortcutAction[] = ['weight', 'scan', 'search', 'quick']

export function parseShortcutUrl(url: string | null | undefined): ShortcutAction | null {
  const m = url?.match(/^openmacro:\/\/log\/([a-z]+)\/?(?:[?#].*)?$/i)
  const action = m?.[1].toLowerCase()
  return action && (ACTIONS as readonly string[]).includes(action) ? (action as ShortcutAction) : null
}
