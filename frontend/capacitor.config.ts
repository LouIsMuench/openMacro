import type { CapacitorConfig } from '@capacitor/cli'
import { THEME_BG } from './src/lib/theme.ts'

/**
 * Android app (Capacitor): the production web build is bundled into the APK and runs offline in the
 * system WebView. Build with `npm run build:native && npx cap sync android` (see scripts/build-apk.sh).
 * The appId is the app's permanent identity on Android (updates, data, permissions) — never change it.
 */
const config: CapacitorConfig = {
  appId: 'io.github.louismuench.openmacro',
  appName: 'openMacro',
  webDir: 'dist',
  android: {
    // Dark app background behind the WebView while it starts (matches --color-bg).
    backgroundColor: THEME_BG.dark,
  },
  plugins: {
    Keyboard: { resize: 'body' },
    // Status-bar icon of reminders (res/drawable/ic_stat_openmacro.xml, white on transparent).
    LocalNotifications: { smallIcon: 'ic_stat_openmacro', iconColor: '#d6a8e4' },
    // Edge-to-edge: the WebView fills the screen and env(safe-area-inset-*) (used by pt-safe/pb-safe)
    // carries the real insets; light status-bar icons on the dark UI.
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' },
  },
}

export default config
