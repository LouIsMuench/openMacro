import { useEffect, useRef, useState } from 'react'
import { t } from '../../i18n'
import { buildLabelPrompt } from '../../lib/ai/prompts'
import type { AiError as AiErrorCode } from '../../lib/ai/provider'
import { hasNutrition } from '../../lib/ai/validate'
import { CameraDeniedError, takePhoto } from '../../platform/camera'
import { toJpegBase64 } from '../../platform/image'
import { runAi } from '../../platform/ai/run'
import { useUI } from '../../store/useUI'
import { IconCamera } from '../icons'
import { Sheet } from '../Sheet'
import { Notice } from '../ui/Notice'
import { AiError } from './AiError'
import { withAiConsent } from './ConsentSheet'
import { labelToPrefill } from './labelPrefill'

type State = { s: 'idle' } | { s: 'reading' } | { s: 'error'; error: AiErrorCode } | { s: 'noTable' } | { s: 'denied' }

/**
 * F2 (6.4): photograph the nutrition table (and optionally the front), read the values, open the food editor
 * filled in. Photos live only in this component's memory and are sent once.
 */
export function LabelPhotoSheet() {
  const req = useUI((s) => s.labelPhoto)
  const [table, setTable] = useState<Blob | null>(null)
  const [front, setFront] = useState<Blob | null>(null)
  const [state, setState] = useState<State>({ s: 'idle' })
  const abort = useRef<AbortController | null>(null)
  const open = !!req

  // A new request starts empty; closing forgets the photos.
  useEffect(() => {
    if (!open) {
      abort.current?.abort()
      setTable(null)
      setFront(null)
      setState({ s: 'idle' })
    }
  }, [open])

  const close = () => useUI.getState().set({ labelPhoto: null })
  const byHand = () => {
    close()
    useUI.getState().set({ drawerEditor: { kind: 'food', barcode: req?.barcode } })
  }
  const shoot = async (set: (b: Blob | null) => void) => {
    try {
      const b = await takePhoto()
      if (b) {
        set(b)
        setState({ s: 'idle' })
      }
    } catch (e) {
      if (e instanceof CameraDeniedError) setState({ s: 'denied' })
    }
  }
  const read = async () => {
    if (!table) return
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setState({ s: 'reading' })
    try {
      const images = await Promise.all(
        [table, front].filter((b): b is Blob => !!b).map(async (b) => ({ mediaType: 'image/jpeg' as const, base64: await toJpegBase64(b) })),
      )
      const r = await runAi('label', buildLabelPrompt(images), ctrl.signal)
      if (ctrl.signal.aborted) return
      if (!r.ok) return setState(r.error === 'cancelled' ? { s: 'idle' } : { s: 'error', error: r.error })
      if (!hasNutrition(r.value)) return setState({ s: 'noTable' })
      const barcode = req?.barcode
      close()
      useUI.getState().set({ drawerEditor: { kind: 'food', barcode, prefill: labelToPrefill(r.value, barcode), stamp: Date.now() } })
    } catch {
      if (!ctrl.signal.aborted) setState({ s: 'error', error: 'bad-response' })
    }
  }

  const reading = state.s === 'reading'
  return (
    <Sheet
      open={open}
      onClose={close}
      title={t('Photograph the label')}
      size="auto"
      footer={
        <div className="px-4 py-3">
          {reading ? (
            <div className="flex items-center gap-3">
              <p role="status" className="flex-1 text-body">
                {t('Reading label …')}
              </p>
              <button type="button" className="btn" onClick={() => abort.current?.abort()}>
                {t('Cancel')}
              </button>
            </div>
          ) : (
            <>
              {!table && <p className="pb-2 text-label text-muted">{t('Take a photo of the nutrition table first.')}</p>}
              <button type="button" className="btn btn-primary w-full" disabled={!table} onClick={() => withAiConsent(() => void read())}>
                {t('Read values')}
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-3 px-4 pb-4 pt-1">
        <PhotoField title={t('Nutrition table')} photo={table} onShoot={() => void shoot(setTable)} disabled={reading} />
        <PhotoField title={t('Front with the name (optional)')} photo={front} onShoot={() => void shoot(setFront)} disabled={reading} />
        {state.s === 'error' && <AiError error={state.error} onRetry={() => void read()} manualLabel={t('Fill in by hand')} onManual={byHand} />}
        {state.s === 'noTable' && (
          <Notice>
            <p role="alert">{t('No nutrition table found in the photo.')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className="btn on-bg" onClick={() => void shoot(setTable)}>
                {t('Retake')}
              </button>
              <button type="button" className="btn on-bg" onClick={byHand}>
                {t('Fill in by hand')}
              </button>
            </div>
          </Notice>
        )}
        {state.s === 'denied' && (
          <Notice>
            <p role="alert">{t('The camera is not allowed. Allow it in the system settings or fill in the values by hand.')}</p>
            <button type="button" className="btn on-bg mt-3 w-full" onClick={byHand}>
              {t('Fill in by hand')}
            </button>
          </Notice>
        )}
      </div>
    </Sheet>
  )
}

function PhotoField({ title, photo, onShoot, disabled }: { title: string; photo: Blob | null; onShoot(): void; disabled: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!photo) return setUrl(null)
    const u = URL.createObjectURL(photo)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photo])
  return (
    <div className="flex min-h-14 items-center gap-3">
      {url ? (
        <img src={url} alt={title} className="h-20 w-20 shrink-0 rounded-control object-cover" />
      ) : (
        <span className="grid h-20 w-20 shrink-0 place-items-center rounded-control bg-surface-2 text-muted" aria-hidden>
          <IconCamera width={24} height={24} />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-body font-medium">{title}</p>
        <button type="button" className="btn w-full" onClick={onShoot} disabled={disabled}>
          {photo ? t('Retake') : t('Take photo')}
        </button>
      </div>
    </div>
  )
}
