import { findKey } from '@/domain/findKeys'
import { signed } from '@/domain/derived'
import { partsText, sum } from '@/domain/modifiers'
import { useModifiers } from '@/hooks/useModifiers'
import { DEATH_SAVE_LIMIT, REMEMBERED_FAILURES_LIMIT, type DeathSaveKind } from '@shared/constants'
import { DEATH_STATUS_LABEL, PIP_NUMERALS, deathStatus, tallyOf } from '@/domain/deathSaves'
import { selectCarryDeathFailures, selectDeathSaves, selectHp, selectRememberedFailures } from '@/state/selectors'
import { usePlayStore } from '@/state/session'
import { SaveMark, SkullIcon } from './Ornaments'

const PIPS = Array.from({ length: DEATH_SAVE_LIMIT }, (_, i) => i + 1)

const ROWS = [
  { save: 'success', label: 'Successes' },
  { save: 'failure', label: 'Failures' }
] as const satisfies readonly { save: DeathSaveKind; label: string }[]

const STATUS_HINT = {
  dying: 'Roll a d20 at the start of each of your turns.',
  stable: 'Unconscious, but no longer rolling. Any damage starts the rolls again; healing brings you back.',
  dead: 'Three failures. Take back the last mark if the table rules otherwise.'
} as const

interface SaveRowProps {
  save: DeathSaveKind
  label: string
  count: number
  /** How many seals can be pressed; the ones past it are drawn but inert. */
  limit?: number
  onTap(pip: number): void
}

/** One ledger line: the name of the tally and a seal for each roll. A tap on a seal marks up to it, or takes the last marked one back. */
function SaveRow({ save, label, count, limit = DEATH_SAVE_LIMIT, onTap }: SaveRowProps): React.JSX.Element {
  return (
    <div className="deathsaves__row" data-kind={save} role="group" aria-label={`${label}: ${count} of ${DEATH_SAVE_LIMIT}`}>
      <span className="deathsaves__label">{label}</span>
      <span className="deathsaves__leader" aria-hidden="true" />
      {PIPS.map((pip) => (
        <button
          key={pip}
          type="button"
          className="save-pip"
          data-numeral={PIP_NUMERALS[pip - 1]}
          aria-pressed={pip <= count}
          aria-label={`${label} ${pip} of ${DEATH_SAVE_LIMIT}`}
          disabled={pip > limit}
          onClick={() => onTap(pip)}
        >
          {pip <= count && <SaveMark kind={save} />}
        </button>
      ))}
    </div>
  )
}

/** The table ruling, as a standing switch: it never changes the marks, only whether the next fall starts with the failures. */
function CarryToggle(): React.JSX.Element {
  const carry = usePlayStore(selectCarryDeathFailures)
  const setCarry = usePlayStore((s) => s.setCarryDeathFailures)
  return (
    <label className="deathsaves__carry">
      <input type="checkbox" checked={carry} onChange={(e) => setCarry(e.target.checked)} />
      <span>Failures carry over to the next fall</span>
    </label>
  )
}

/**
 * Death saving throws, drawn as an old broadside ("Memento mori"): a ledger line for each tally, a seal of wax for every roll, pressed with a
 * laurel for a success and a skull for a failure, and the status stamped in ink. Drawn only while the character is at 0 hit points. The player rolls at the table and taps the result in: a pip past
 * the count marks up to it, the last marked pip takes itself back. Hit points coming back ends it (see `adjustHp`), and damage at 0 marks a
 * failure by itself, so this panel is mostly for the rolls. A natural 20 is healing 1, so it goes through the ordinary hit point action.
 */
export function DeathSavesPanel(): React.JSX.Element | null {
  const hp = usePlayStore(selectHp)
  const saves = usePlayStore(selectDeathSaves)
  const adjustHp = usePlayStore((s) => s.adjustHp)
  const mark = usePlayStore((s) => s.markDeathSave)
  const parts = useModifiers().deathSave
  if (hp !== 0) return null
  const status = deathStatus(hp, saves)
  if (status === 'up') return null

  return (
    <section className="panel deathsaves" data-find={findKey.panel('deathsaves')} data-status={status} aria-label="Death saving throws">
      <h2 className="panel__title">
        <SkullIcon />
        Death saves
      </h2>
      <p className="deathsaves__motto" aria-hidden="true">
        Memento mori
      </p>
      <p className="deathsaves__status" role="status">
        {DEATH_STATUS_LABEL[status]}
      </p>
      {ROWS.map(({ save, label }) => (
        <SaveRow key={save} save={save} label={label} count={tallyOf(saves, save)} onTap={(pip) => mark(save, pip)} />
      ))}
      <p className="deathsaves__hint">{STATUS_HINT[status]}</p>
      {status !== 'dead' && (
        <button type="button" className="btn deathsaves__rise" onClick={() => adjustHp(1)} title="A natural 20 on a death save: regain 1 hit point and stop rolling">
          Natural 20: back up with 1 hit point
        </button>
      )}
      <CarryToggle />
      <p className="deathsaves__rules">10 or more is a success, less is a failure. A natural 1 is two failures.</p>
      {parts.length > 0 && (
        <p className="deathsaves__rules">
          Add {signed(sum(parts))} to each roll: {partsText(parts)}.
        </p>
      )}
    </section>
  )
}

function carriedNote(carry: boolean, failures: number): string {
  if (!carry) return 'Noted from the last fall. They will not carry over unless the box is ticked. A long rest clears them.'
  if (failures === 0) return 'No failures to carry yet. Those of a fall are kept until a long rest.'
  return 'The next fall starts with these. A long rest clears them.'
}

/**
 * The quiet counterpart, above 0 hit points: the failures remembered from the last fall, which the player can still correct or choose to keep.
 * Drawn while there are any, or while the carry-over switch is on (so it can be switched off).
 */
export function CarriedSavesPanel(): React.JSX.Element | null {
  const hp = usePlayStore(selectHp)
  const failures = usePlayStore(selectRememberedFailures)
  const carry = usePlayStore(selectCarryDeathFailures)
  const mark = usePlayStore((s) => s.markRememberedFailure)
  if (hp === null || hp === 0 || (failures === 0 && !carry)) return null

  return (
    <section className="panel deathcarry" aria-label="Death save failures from the last fall">
      <h2 className="panel__title">
        <SkullIcon />
        Carried failures
      </h2>
      <SaveRow save="failure" label="Failures" count={failures} limit={REMEMBERED_FAILURES_LIMIT} onTap={mark} />
      <CarryToggle />
      <p className="deathsaves__rules">{carriedNote(carry, failures)}</p>
    </section>
  )
}
