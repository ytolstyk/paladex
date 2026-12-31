import { findKey } from '@/domain/findKeys'
import { useCallback, useRef, useState } from 'react'
import { partsText, vitalParts } from '@/domain/modifiers'
import { hpPercent, LOW_HP_PERCENT } from '@/domain/vitals'
import { useDismiss } from '@/hooks/useDismiss'
import { usePlayStore } from '@/state/session'

/** The hit-point block in the banner. Click it to take damage or heal by an amount, or to set the hit points to an exact number. */
export function HpControl(): React.JSX.Element | null {
  const vitals = usePlayStore((s) => s.play?.vitals)
  const adjustHp = usePlayStore((s) => s.adjustHp)
  const setHp = usePlayStore((s) => s.setHp)
  const setTempHp = usePlayStore((s) => s.setTempHp)
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const box = useRef<HTMLDivElement>(null)

  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, box, close)

  if (!vitals) return null
  const done = (): void => {
    setAmount('')
    setOpen(false)
  }
  const maxNote = usePlayStore((s) => (s.play ? partsText(vitalParts(s.play.overrides, s.play.buffs, 'hpMax')) : '')) || undefined
  const hpPct = hpPercent(vitals.hp, vitals.hpMax)
  const low = hpPct <= LOW_HP_PERCENT
  const parsed = Number.parseInt(amount, 10)
  const isNumber = Number.isSafeInteger(parsed)
  const valid = isNumber && parsed > 0
  const settable = isNumber && parsed >= 0

  const apply = (sign: 1 | -1): void => {
    if (!valid) return
    adjustHp(sign * parsed)
    done()
  }

  const set = (): void => {
    if (!settable) return
    setHp(parsed)
    done()
  }

  const setTemp = (): void => {
    if (!settable) return
    setTempHp(parsed)
    done()
  }

  return (
    <div className="hp" ref={box} data-find={findKey.vital('hp')}>
      <button
        type="button"
        className="vital vital--hp"
        aria-expanded={open}
        aria-label={`Hit points ${vitals.hp} of ${vitals.hpMax}${vitals.tempHp ? `, ${vitals.tempHp} temporary` : ''}. Change hit points`}
        onClick={() => setOpen((o) => !o)}
      >
        <div className="hp-bar" role="img" aria-label={`${Math.round(hpPct)} percent health`} data-low={low || undefined}>
          <div className="hp-bar__fill" style={{ width: `${hpPct}%` }} />
        </div>
        <span className="vital__value">
          {vitals.hp}
          <span className="vital__of" title={maxNote}> of {vitals.hpMax}</span>
          {vitals.tempHp > 0 && <span className="vital__temp"> +{vitals.tempHp}</span>}
        </span>
        <span className="vital__label">Hit points</span>
      </button>
      {open && (
        <div className="hp-popover" role="dialog" aria-label="Change hit points">
          <input
            className="field"
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Amount"
            aria-label="Amount"
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <div className="hp-popover__actions">
            <button type="button" className="btn btn--danger" disabled={!valid} onClick={() => apply(-1)}>
              Take damage
            </button>
            <button type="button" className="btn" disabled={!valid} onClick={() => apply(1)}>
              Heal
            </button>
            <button type="button" className="btn" disabled={!settable} title={`Set hit points to exactly this number (0 to ${vitals.hpMax})`} onClick={set}>
              Set to
            </button>
            <button
              type="button"
              className="btn"
              disabled={!settable}
              title="Temporary hit points: this number replaces any you have (they never add up). 0 ends them"
              onClick={setTemp}
            >
              Temp HP
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
