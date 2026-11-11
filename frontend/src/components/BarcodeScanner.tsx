import { useEffect, useRef, useState } from 'react'
import { isValidGtin } from '../lib/openFoodFacts'
import { isNative, scanBarcodeNative } from '../platform'
import { t } from '../i18n'

/** Minimal typing for the Shape Detection API (Chromium/Android); not in TS's DOM lib. */
interface DetectedBarcode {
  rawValue: string
  format: string
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>
}
interface BarcodeDetectorCtor {
  new (opts: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats(): Promise<string[]>
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']

/** UPC-E's check digit is computed on the expanded UPC-A, so only validate the other formats. */
const plausible = (code: string, format: string) => format === 'upc_e' || /upc_e/i.test(format) || isValidGtin(code)

type Status = 'starting' | 'scanning' | 'unsupported' | 'denied' | 'error'

/** Android app: Google's ML Kit code scanner (own camera screen, works offline, no camera permission). */
function NativeScanner({ onDetected }: { onDetected(code: string): void }) {
  const [state, setState] = useState<'idle' | 'scanning' | 'error'>('idle')
  const [manual, setManual] = useState('')
  const start = async () => {
    setState('scanning')
    try {
      const code = await scanBarcodeNative()
      setState('idle')
      if (code) {
        navigator.vibrate?.(40)
        onDetected(code)
      }
    } catch {
      setState('error')
    }
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: open the scanner once when the tab opens
  useEffect(() => {
    void start()
  }, [])
  return (
    <div className="space-y-3">
      <button className="btn btn-primary w-full !py-4 text-body" onClick={() => void start()} disabled={state === 'scanning'}>
        {state === 'scanning' ? t('Scanning…') : t('Scan barcode')}
      </button>
      {state === 'error' && <p className="text-label text-muted">{t('The scanner could not start. Enter the barcode below.')}</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const c = manual.replace(/\D/g, '')
          if (c.length >= 8) onDetected(c)
        }}
      >
        <input
          className="field"
          inputMode="numeric"
          placeholder={t('Enter barcode manually')}
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          aria-label={t('Barcode')}
        />
        <button className="btn" type="submit" disabled={manual.replace(/\D/g, '').length < 8}>
          {t('Search')}
        </button>
      </form>
    </div>
  )
}

/**
 * Camera barcode scanner. Uses the native BarcodeDetector (Android Chrome) via
 * getUserMedia({ video: { facingMode: 'environment' } }) and falls back to @zxing/browser.
 * Calls `onDetected` once per mount; remount (change `key`) to scan again.
 */
export function BarcodeScanner(props: { onDetected(code: string): void; paused?: boolean }) {
  return isNative() ? <NativeScanner onDetected={props.onDetected} /> : <WebScanner {...props} />
}

function WebScanner({ onDetected, paused = false }: { onDetected(code: string): void; paused?: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<Status>('starting')
  const [engine, setEngine] = useState<'native' | 'zxing' | null>(null)
  const [manual, setManual] = useState('')
  const done = useRef(false)
  const onDetectedRef = useRef(onDetected)
  onDetectedRef.current = onDetected

  useEffect(() => {
    if (paused) return
    let cancelled = false
    let stream: MediaStream | null = null
    let stopZxing: (() => void) | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    const hit = (code: string, format: string) => {
      if (done.current || cancelled || !plausible(code, format)) return
      done.current = true
      navigator.vibrate?.(40)
      onDetectedRef.current(code)
    }

    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setStatus('unsupported')
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      } catch (e) {
        return setStatus(e instanceof DOMException && e.name === 'NotAllowedError' ? 'denied' : 'unsupported')
      }
      if (cancelled || !video.current) {
        for (const t of stream.getTracks()) t.stop()
        return
      }
      const el = video.current
      el.srcObject = stream
      await el.play().catch(() => {})
      setStatus('scanning')

      const Native = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector
      const supported = Native ? await Native.getSupportedFormats().catch(() => [] as string[]) : []
      if (Native && FORMATS.some((f) => supported.includes(f))) {
        setEngine('native')
        const detector = new Native({ formats: FORMATS.filter((f) => supported.includes(f)) })
        const loop = async () => {
          if (cancelled || done.current) return
          if (el.readyState >= 2) {
            const found = await detector.detect(el).catch(() => [])
            if (found[0]) hit(found[0].rawValue, found[0].format)
          }
          timer = setTimeout(loop, 150)
        }
        void loop()
        return
      }

      setEngine('zxing')
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
      if (cancelled) return
      const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]]])
      const reader = new BrowserMultiFormatReader(hints)
      const controls = await reader.decodeFromVideoElement(el, (result) => {
        if (result) hit(result.getText(), BarcodeFormat[result.getBarcodeFormat()])
      })
      stopZxing = () => controls.stop()
      if (cancelled) stopZxing()
    })().catch(() => !cancelled && setStatus('error'))

    return () => {
      cancelled = true
      clearTimeout(timer)
      stopZxing?.()
      for (const t of stream?.getTracks() ?? []) t.stop()
    }
  }, [paused])

  const submitManual = () => {
    const code = manual.replace(/\D/g, '')
    if (code.length >= 8) onDetected(code)
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-line bg-black">
        <video ref={video} className="h-full w-full object-cover" playsInline muted />
        {status === 'scanning' && (
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-control border-2 border-accent/80" />
        )}
        {status !== 'scanning' && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-label text-muted">
            {status === 'starting' && t('Starting camera…')}
            {status === 'denied' && t('Camera access denied. Allow the camera in your browser settings or enter the barcode below.')}
            {status === 'unsupported' && t('No camera available (or no secure connection/HTTPS). Enter the barcode below.')}
            {status === 'error' && t('The scanner could not be started. Enter the barcode below.')}
          </div>
        )}
        {engine && status === 'scanning' && (
          <span className="absolute bottom-2 right-2 rounded-control bg-black/60 px-1.5 py-0.5 text-micro text-muted">
            {engine === 'native' ? 'BarcodeDetector' : 'ZXing'}
          </span>
        )}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          submitManual()
        }}
      >
        <input
          className="field"
          inputMode="numeric"
          placeholder={t('Enter barcode manually')}
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          aria-label={t('Barcode')}
        />
        <button className="btn" type="submit" disabled={manual.replace(/\D/g, '').length < 8}>
          {t('Search')}
        </button>
      </form>
    </div>
  )
}
