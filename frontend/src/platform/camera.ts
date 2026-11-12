import { isNative } from './index'

/**
 * One photo for the label reader (F2), only in memory — never stored.
 *   Android app: `@capacitor/camera` (camera or gallery, the system asks). `getPhoto` is marked deprecated in
 *   v8 but is the one call that still offers both sources in one prompt.
 *   Browser: a hidden file input with `capture="environment"` (camera on phones, file picker elsewhere).
 * `null` = cancelled. Throws `CameraDeniedError` when the camera permission was refused.
 */
export class CameraDeniedError extends Error {
  constructor() {
    super('camera-denied')
    this.name = 'CameraDeniedError'
  }
}

export async function takePhoto(): Promise<Blob | null> {
  if (isNative()) return takeNative()
  return pickInBrowser()
}

async function takeNative(): Promise<Blob | null> {
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera')
  try {
    const photo = await Camera.getPhoto({ resultType: CameraResultType.DataUrl, source: CameraSource.Prompt, quality: 85 })
    if (!photo.dataUrl) return null
    // Decoded by hand (fetch(dataUrl) would need `data:` in the CSP connect-src).
    const [head, b64] = photo.dataUrl.split(',')
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
    return new Blob([bytes], { type: head.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg' })
  } catch (e) {
    const msg = String((e as Error)?.message ?? e)
    if (/denied|permission/i.test(msg)) throw new CameraDeniedError()
    return null // cancelled by the user
  }
}

function pickInBrowser(): Promise<Blob | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.setAttribute('capture', 'environment')
    input.style.display = 'none'
    const done = (b: Blob | null) => {
      input.remove()
      resolve(b)
    }
    input.addEventListener('change', () => done(input.files?.[0] ?? null))
    input.addEventListener('cancel', () => done(null))
    document.body.append(input)
    input.click()
  })
}
