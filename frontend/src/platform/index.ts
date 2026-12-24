import { Capacitor } from '@capacitor/core'
import type { BackupFolder } from '../lib/autoBackup'
import { t } from '../i18n'

/**
 * Thin platform layer: the same app runs as a PWA in the browser and as the Android app (Capacitor).
 * Views call these functions; native plugins are imported lazily so the web bundle stays small.
 */
export const isNative = () => Capacitor.isNativePlatform()

/** App-icon shortcuts: the URL the app was started with, then every URL while it runs (Android app). */
export async function installUrlHandler(onUrl: (url: string) => void) {
  if (!isNative()) return
  const { App } = await import('@capacitor/app')
  const launch = await App.getLaunchUrl().catch(() => undefined)
  if (launch?.url) onUrl(launch.url)
  await App.addListener('appUrlOpen', (e) => onUrl(e.url))
}

/** Status / navigation bar icons that fit the current theme (Android app). */
export async function setSystemBarsTheme(theme: 'dark' | 'light') {
  if (!isNative()) return
  const { SystemBars, SystemBarsStyle } = await import('@capacitor/core')
  await SystemBars.setStyle({ style: theme === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {})
}

/** Shares a text (food, recipe). Native share sheet in the app, Web Share or clipboard in the browser. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  try {
    if (isNative()) {
      const { Share } = await import('@capacitor/share')
      await Share.share({ title, text, dialogTitle: title })
      return 'shared'
    }
    if (navigator.share) {
      await navigator.share({ title, text })
      return 'shared'
    }
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'cancelled'
  }
}

/**
 * Hands a file to the user: in the app it is written to the cache and opened in the share sheet
 * (Drive, mail, Files …); in the browser the Web Share API is used where it supports files, else a download.
 */
export async function shareFile(name: string, contents: string, dialogTitle = t('Save backup')): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isNative()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const { uri } = await Filesystem.writeFile({ path: name, data: contents, directory: Directory.Cache, encoding: Encoding.UTF8 })
    try {
      await Share.share({ title: name, files: [uri], dialogTitle })
      return 'shared'
    } catch {
      return 'cancelled'
    }
  }
  const file = new File([contents], name, { type: 'application/json' })
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
  }
  downloadFile(name, file)
  return 'downloaded'
}

/** Browser download of a file (Downloads folder). */
export function downloadFile(name: string, file: Blob) {
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Android hardware back: step back through the app's own layers (sheets, drawer pages, detail pages —
 * each owns a history entry, see store/backButton.ts); with nothing open, send the app to the background.
 */
export async function installNativeBackButton(back: () => boolean) {
  if (!isNative()) return
  const { App } = await import('@capacitor/app')
  await App.addListener('backButton', () => {
    if (back()) return
    void App.minimizeApp()
  })
}

/** Public folder for automatic backups in the app: Documents/openMacro (survives uninstalling the app). */
export const NATIVE_BACKUP_DIR = 'openMacro'

/** The app's backup folder as a `BackupFolder` (see lib/autoBackup) on top of Capacitor Filesystem. */
export async function nativeBackupFolder(): Promise<BackupFolder> {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const dir = { directory: Directory.Documents }
  await Filesystem.mkdir({ ...dir, path: NATIVE_BACKUP_DIR, recursive: true }).catch(() => {}) // exists already
  return {
    name: `Documents/${NATIVE_BACKUP_DIR}`,
    getFileHandle: async (name) => ({
      createWritable: async () => {
        let buf = ''
        return {
          write: async (d: string) => {
            buf += d
          },
          close: async () => {
            await Filesystem.writeFile({ ...dir, path: `${NATIVE_BACKUP_DIR}/${name}`, data: buf, encoding: Encoding.UTF8 })
          },
        }
      },
    }),
    removeEntry: async (name) => {
      await Filesystem.deleteFile({ ...dir, path: `${NATIVE_BACKUP_DIR}/${name}` })
    },
    async *keys() {
      const { files } = await Filesystem.readdir({ ...dir, path: NATIVE_BACKUP_DIR })
      for (const f of files) yield f.name
    },
  }
}

/**
 * Native barcode scan with Google's code scanner (ML Kit): its own camera UI, no camera permission
 * needed. Returns null when cancelled; throws when the scanner is unavailable.
 */
export async function scanBarcodeNative(): Promise<string | null> {
  const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning')
  const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()
  if (!available) await BarcodeScanner.installGoogleBarcodeScannerModule()
  try {
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE] })
    return barcodes[0]?.rawValue ?? null
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return null
    throw e
  }
}
