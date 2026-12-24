import type { ComponentType, ReactNode, SVGProps } from 'react'
import { IconDrop, IconFootprints, IconPlus, IconScale } from '../../components/icons'
import { fmt0, fmtW, wu } from '../../lib/format'
import type { ISODate } from '../../lib/types'
import { addWater, WATER_STEP_ML } from '../../lib/water'
import { undoable } from '../../store/undo'
import { useStore } from '../../store/useStore'
import { useUI } from '../../store/useUI'
import { t } from '../../i18n'

/** The look of a day value: also used by the note under the row. */
export const CHIP = 'pressable inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 text-label tabular-nums'

function Chip({ Icon, label, onClick, children }: { Icon: ComponentType<SVGProps<SVGSVGElement>>; label: string; onClick?(): void; children: ReactNode }) {
  const body = (
    <>
      <Icon width={16} height={16} aria-hidden />
      {children}
    </>
  )
  // Without an action (steps from Health Connect) it is a plain value, not a button.
  return onClick ? (
    <button type="button" className={CHIP} aria-label={label} onClick={onClick}>
      {body}
    </button>
  ) : (
    <span className={`${CHIP} !cursor-default`} role="img" aria-label={label}>
      {body}
    </span>
  )
}

/**
 * "Day values" in the food log ([J-03]): weight, steps and (when switched on) water of the shown day — a fixed place
 * to see them and to add them. Weight and steps open the weight sheet for this day; water adds 250 ml with undo.
 */
export function DayValues({ date }: { date: ISODate }) {
  const day = useStore((s) => s.days[date])
  const waterOn = useStore((s) => !!s.settings.waterEnabled)
  const openWeight = () => useUI.getState().openWeight(date)
  const kg = day?.scaleWeight
  const steps = day?.steps
  const water = day?.waterMl ?? 0
  const stepsFromHealth = day?.sources?.steps === 'health'
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3" data-testid="day-values">
      <Chip Icon={IconScale} label={kg != null ? t('Weight today: {kg} {wu}', { kg: fmtW(kg), wu: wu() }) : t('Add weight')} onClick={openWeight}>
        {kg != null ? (
          `${fmtW(kg)} ${wu()}`
        ) : (
          <>
            {t('Weight')}
            <IconPlus width={16} height={16} aria-hidden />
          </>
        )}
      </Chip>
      <Chip
        Icon={IconFootprints}
        label={`${t('Steps: {n}', { n: steps != null ? fmt0(steps) : '–' })}${stepsFromHealth ? ' · Health Connect' : ''}`}
        onClick={stepsFromHealth ? undefined : () => useUI.getState().openWeight(date, 'steps')}
      >
        {steps != null ? fmt0(steps) : '–'}
      </Chip>
      {waterOn && (
        <Chip
          Icon={IconDrop}
          label={t('Water: {n} ml, tap to add 250 ml', { n: fmt0(water) })}
          onClick={() => undoable(t('+250 ml water'), () => useStore.getState().logDay(date, { waterMl: addWater(day?.waterMl, WATER_STEP_ML) }))}
        >
          {fmt0(water)} ml
        </Chip>
      )}
    </div>
  )
}
