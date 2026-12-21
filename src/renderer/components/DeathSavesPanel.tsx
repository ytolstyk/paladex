import { DEATH_SAVE_LIMIT, type DeathSaveKind } from '@shared/constants'
import { DEATH_STATUS_LABEL, PIP_NUMERALS, deathStatus, tallyOf } from '@/domain/deathSaves'
import { selectDeathSaves, selectHp } from '@/state/selectors'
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

/**
 * Death saving throws, drawn as an old broadside ("Memento mori"): a ledger line for each tally, a seal of wax for every roll, pressed with a
 * laurel for a success and a skull for a failure, and the status stamped in ink. Drawn only while the character is at 0 hit points. The player rolls at the table and taps the result in: a pip past
 * the count marks up to it, the last marked pip takes itself back. Hit points coming back clears it (see `adjustHp`), and damage at 0 marks a
 * failure by itself, so this panel is mostly for the rolls. A natural 20 is healing 1, so it goes through the ordinary hit point action.
 */
export function DeathSavesPanel(): React.JSX.Element | null {
  const hp = usePlayStore(selectHp)
  const saves = usePlayStore(selectDeathSaves)
  const mark = usePlayStore((s) => s.markDeathSave)
  const adjustHp = usePlayStore((s) => s.adjustHp)
  if (hp !== 0) return null
  const status = deathStatus(hp, saves)
  if (status === 'up') return null

  return (
    <section className="panel deathsaves" data-status={status} aria-label="Death saving throws">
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
      {ROWS.map(({ save, label }) => {
        const count = tallyOf(saves, save)
        return (
          <div key={save} className="deathsaves__row" data-kind={save} role="group" aria-label={`${label}: ${count} of ${DEATH_SAVE_LIMIT}`}>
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
                onClick={() => mark(save, pip)}
              >
                {pip <= count && <SaveMark kind={save} />}
              </button>
            ))}
          </div>
        )
      })}
      <p className="deathsaves__hint">{STATUS_HINT[status]}</p>
      {status !== 'dead' && (
        <button type="button" className="btn deathsaves__rise" onClick={() => adjustHp(1)} title="A natural 20 on a death save: regain 1 hit point and clear the tally">
          Natural 20: back up with 1 hit point
        </button>
      )}
      <p className="deathsaves__rules">10 or more is a success, less is a failure. A natural 1 is two failures.</p>
    </section>
  )
}
