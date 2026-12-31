import { findKey } from '@/domain/findKeys'
import { useRef } from 'react'
import { CONDITIONS, EXHAUSTION_MAX, type ConditionId } from '@shared/constants'
import { CONDITION_INFO } from '@/domain/conditions'
import { EXHAUSTION_RULES, exhaustionEffect } from '@/domain/exhaustion'
import { selectConditions, selectConditionSources, selectExhaustion } from '@/state/selectors'
import { usePlayStore } from '@/state/session'
import { Chip } from './Chip'
import { NameField } from './NameField'
import { ConditionIcon } from './Ornaments'

/**
 * Conditions on the character, marked by hand (2024 rules). Only the active ones are listed, each with what it does one click open and a
 * button to take it off; the grid of all of them is behind "Add condition", and every condition's rules are in "All conditions". Nothing is enforced here
 * except that a condition which makes the character Incapacitated ends concentration, which the toast says.
 */
export function ConditionsPanel(): React.JSX.Element {
  const active = usePlayStore(selectConditions)
  const toggle = usePlayStore((s) => s.toggleCondition)
  const sources = usePlayStore(selectConditionSources)
  const setSource = usePlayStore((s) => s.setConditionSource)
  const picker = useRef<HTMLDetailsElement>(null)
  const focusPicker = (): void => picker.current?.querySelector('summary')?.focus()
  // The grid closes on a pick, so it does not stay open and push the rest of the column away.
  const pick = (id: ConditionId): void => {
    toggle(id)
    if (picker.current) picker.current.open = false
    focusPicker()
  }
  // The pressed button goes with its row, so focus moves on instead of dropping to the page.
  const remove = (id: ConditionId): void => {
    toggle(id)
    focusPicker()
  }

  return (
    <section className="panel conditions" data-find={findKey.panel('conditions')} aria-label="Conditions">
      <h2 className="panel__title">
        <ConditionIcon />
        Conditions
      </h2>
      {active.length > 0 && (
        <ul className="conditions__active" aria-label="Active conditions">
          {active.map((id) => (
            <li key={id} className="condition" data-find={findKey.condition(id)}>
              <details>
                <summary>
                  <strong className="condition__name">{CONDITION_INFO[id].name}</strong>
                  <span className="condition__summary muted">{CONDITION_INFO[id].summary}</span>
                </summary>
                <EffectList id={id} />
              </details>
              <div className="condition__source">
                <NameField
                  name={sources[id] ?? ''}
                  text={sources[id] ? `from ${sources[id]}` : 'from who?'}
                  title={sources[id] ? `From ${sources[id]}: press to change` : 'Say who caused it (optional)'}
                  label={`Who caused ${CONDITION_INFO[id].name}`}
                  onSave={(typed) => setSource(id, typed)}
                />
              </div>
              <button type="button" className="step condition__remove" onClick={() => remove(id)} aria-label={`Remove ${CONDITION_INFO[id].name}`} title="Remove">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <ExhaustionStepper />
      <details className="conditions__add" ref={picker}>
        <summary>Add condition</summary>
        <div className="chips conditions__chips" role="group" aria-label="Conditions on you">
          {CONDITIONS.map((id) => (
            <Chip key={id} pressed={active.includes(id)} title={CONDITION_INFO[id].summary} onClick={() => pick(id)}>
              {CONDITION_INFO[id].name}
            </Chip>
          ))}
        </div>
      </details>
      <details className="conditions__all">
        <summary>All conditions</summary>
        <dl className="conditions__rules">
          <div>
            <dt>Exhaustion</dt>
            <dd>
              <ul className="condition__effects">
                {EXHAUSTION_RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </dd>
          </div>
          {CONDITIONS.map((id) => (
            <div key={id}>
              <dt>{CONDITION_INFO[id].name}</dt>
              <dd>
                <EffectList id={id} />
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  )
}

/** Exhaustion is a level, not a switch: a stepper, with what the level costs under it. */
function ExhaustionStepper(): React.JSX.Element {
  const level = usePlayStore(selectExhaustion)
  const adjust = usePlayStore((s) => s.adjustExhaustion)

  return (
    <div className="exhaustion" data-find={findKey.panel('exhaustion')} data-active={level > 0 || undefined} role="group" aria-label="Exhaustion">
      <span className="exhaustion__name">Exhaustion</span>
      <button type="button" className="btn" disabled={level === 0} onClick={() => adjust(-1)} aria-label="Remove a level of exhaustion">
        −
      </button>
      <span className="exhaustion__level" aria-live="polite">
        {level}
      </span>
      <button type="button" className="btn" disabled={level === EXHAUSTION_MAX} onClick={() => adjust(1)} aria-label="Add a level of exhaustion">
        +
      </button>
      {level > 0 && <p className="exhaustion__effect muted">{exhaustionEffect(level)}</p>}
    </div>
  )
}

function EffectList({ id }: { id: ConditionId }): React.JSX.Element {
  return (
    <ul className="condition__effects">
      {CONDITION_INFO[id].effects.map((effect) => (
        <li key={effect}>{effect}</li>
      ))}
    </ul>
  )
}
