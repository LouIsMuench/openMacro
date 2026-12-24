import { useEffect, useState } from 'react'
import { IconPlus } from '../../components/icons'
import type { ISODate } from '../../lib/types'
import { CHIP } from './DayValues'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { t } from '../../i18n'

/**
 * A line of your own about the day, under the day values: what a trend step or an unusual day was about.
 * Saved when the field is left or Enter is pressed (one "Undo" per saved change); an emptied field removes it.
 */
export function DayNote({ date }: { date: ISODate }) {
  const note = useStore((s) => s.days[date]?.note ?? '')
  const [text, setText] = useState(note)
  const [open, setOpen] = useState(!!note)
  // The shown day changed, or the note came in from a sync or an import.
  useEffect(() => {
    setText(note)
    setOpen(!!note)
  }, [note])

  const commit = () => {
    const next = text.trim()
    if (next === note) return
    undoable(next ? t('Note saved') : t('Note removed'), () => useStore.getState().logDay(date, { note: next || undefined }))
  }

  if (!open)
    return (
      <div className="-mt-1 px-4 pb-3">
        <button type="button" className={CHIP} onClick={() => setOpen(true)}>
          {t('Note')}
          <IconPlus width={16} height={16} aria-hidden />
        </button>
      </div>
    )
  return (
    <div className="-mt-1 px-4 pb-3">
      <input
        className="field !mb-0"
        value={text}
        aria-label={t('Note for this day')}
        placeholder={t('Sick, travelling, ate out …')}
        autoFocus={!note}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </div>
  )
}
