import { DEATH_SAVE_LIMIT } from '@shared/constants'
import { DEATH_STATUS_LABEL, PIP_NUMERALS, tallyOf } from '@/domain/deathSaves'
import { HEALTH_LABEL } from '@/domain/vitals'
import type { CompanionView } from '@/domain/companion'
import { RuneRing, SaveMark } from '../Ornaments'

/** Hit points: the biggest thing on the screen, in a colour that says how bad it is before the number is read. */
export function HealthPanel({ health }: Pick<CompanionView, 'health'>): React.JSX.Element {
  const { hp, hpMax, tempHp, percent, state } = health
  return (
    <section className="panel cp-hp" data-state={state} aria-label={`Hit points: ${hp} of ${hpMax}. ${HEALTH_LABEL[state]}`}>
      <div className="cp-head-row">
        <h2 className="cp-title">Hit points</h2>
        <span className="cp-status">{HEALTH_LABEL[state]}</span>
      </div>
      <div className="cp-hp__figures">
        <span className="cp-hp__now">{hp}</span>
        <span className="cp-hp__max">/ {hpMax}</span>
        {tempHp > 0 && (
          <span className="cp-hp__temp">
            +{tempHp}
            <small> temp</small>
          </span>
        )}
      </div>
      {/* Scaled, not resized: a change moves a compositor layer and lays nothing out. */}
      <div className="cp-bar" aria-hidden="true">
        <div className="cp-bar__fill" style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
    </section>
  )
}

/** What the character is holding on to: the concentration spell, and anything else still running. */
export function FocusPanel({ concentration, effects }: Pick<CompanionView, 'concentration' | 'effects'>): React.JSX.Element {
  return (
    <section className="panel cp-focus" data-active={concentration ? true : undefined} aria-label="Concentration">
      {concentration ? (
        <div className="cp-focus__main">
          <RuneRing />
          <div className="cp-focus__text">
            <p className="cp-label">Concentrating on</p>
            <p className="cp-focus__name">{concentration.name}</p>
            {concentration.target && <p className="cp-focus__target">on {concentration.target}</p>}
          </div>
          {concentration.timer && (
            <span className="cp-focus__timer" data-soon={concentration.timer.soon || undefined}>
              {concentration.timer.text}
            </span>
          )}
        </div>
      ) : (
        <p className="cp-focus__none">Not concentrating</p>
      )}
      {effects.length > 0 && (
        <ul className="cp-effects" aria-label="Other running spells">
          {effects.map((effect) => (
            <li key={effect.id} className="cp-effect" data-soon={effect.soon || undefined}>
              <span className="cp-effect__name">
                {effect.name}
                {effect.target && <span className="cp-effect__target"> on {effect.target}</span>}
              </span>
              <span className="cp-effect__left">{effect.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Only drawn while something is wrong: a quiet table has no "Conditions: none" to read. */
export function ConditionsPanel({ conditions, exhaustion, buffs }: Pick<CompanionView, 'conditions' | 'exhaustion' | 'buffs'>): React.JSX.Element | null {
  if (conditions.length === 0 && exhaustion === 0 && buffs.length === 0) return null
  return (
    <section className="panel cp-conditions" aria-label="Conditions">
      <ul>
        {exhaustion > 0 && <li className="cp-condition">Exhaustion {exhaustion}</li>}
        {conditions.map((c) => (
          <li key={c.id} className="cp-condition" title={c.summary}>
            {c.name}
            {c.source && <span className="cp-condition__source"> · {c.source}</span>}
          </li>
        ))}
        {buffs.map((b) => (
          <li key={b.id} className="cp-condition cp-condition--effect" title={b.detail}>
            {b.name}
          </li>
        ))}
      </ul>
    </section>
  )
}

const DEATH_ROWS = [
  { kind: 'success', label: 'Successes' },
  { kind: 'failure', label: 'Failures' }
] as const

/** Only drawn at 0 hit points. Seals carry a laurel or a skull as well as a colour, so the two rows read without telling green from red. */
export function CompanionDeathSaves({ death }: Pick<CompanionView, 'death'>): React.JSX.Element | null {
  if (!death) return null
  return (
    <section className="panel cp-death" data-status={death.status} aria-label={`Death saves: ${DEATH_STATUS_LABEL[death.status]}`}>
      <div className="cp-head-row">
        <h2 className="cp-title">Death saves</h2>
        <span className="cp-status">{DEATH_STATUS_LABEL[death.status]}</span>
      </div>
      {DEATH_ROWS.map(({ kind, label }) => {
        const count = tallyOf(death, kind)
        return (
          <div key={kind} className="cp-death__row" data-kind={kind} role="img" aria-label={`${label}: ${count} of ${DEATH_SAVE_LIMIT}`}>
            <span className="cp-label">{label}</span>
            <span className="cp-death__leader" aria-hidden="true" />
            {Array.from({ length: DEATH_SAVE_LIMIT }, (_, i) => (
              <span key={i} className="cp-save-pip" data-numeral={PIP_NUMERALS[i]} data-marked={i < count || undefined}>
                {i < count && <SaveMark kind={kind} />}
              </span>
            ))}
          </div>
        )
      })}
    </section>
  )
}
