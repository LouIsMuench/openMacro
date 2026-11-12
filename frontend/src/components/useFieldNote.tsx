import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'

/** "Saved" for 1.5 s after a field saved on leaving it, or the allowed range when the value was not taken ([M-06]). */
export function useFieldNote() {
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const saved = () => {
    clearTimeout(timer.current)
    setNote({ text: t('Saved'), ok: true })
    timer.current = window.setTimeout(() => setNote(null), 1500)
  }
  const invalid = (text: string) => {
    clearTimeout(timer.current)
    setNote({ text, ok: false })
  }
  const view = note ? (
    <span role="status" className={`block text-label ${note.ok ? 'text-muted' : ''}`}>
      {note.text}
    </span>
  ) : null
  return { saved, invalid, view }
}
