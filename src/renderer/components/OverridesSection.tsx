import { OVERRIDE_RANGE, OVERRIDE_STATS, type OverrideStat } from '@shared/constants'
import { signed } from '@/domain/derived'
import { findKey } from '@/domain/findKeys'
import { initiativeTotal, partsText, spellNumbers, vitalParts } from '@/domain/modifiers'
import { OVERRIDE_LABEL, overrideOffset, sheetNumber } from '@/domain/overrides'
import { useModifiers } from '@/hooks/useModifiers'
import { useScoredCharacter } from '@/hooks/useScoredCharacter'
import { selectBuffs, selectOverrides } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { CountField } from './CountField'

/** Numbers that are modifiers, so they read with a sign. */
const SIGNED: Record<OverrideStat, boolean> = { speed: false, ac: false, hpMax: false, initiative: true, spellDc: false, spellAttack: true }

/**
 * "Set your own numbers": for when the table's number is not the sheet's. The field is the number before effects and ability
 * changes; beside it is what is in force now and why.
 */
export function OverridesSection(): React.JSX.Element {
  const overrides = usePlayStore(selectOverrides)
  const vitals = usePlayStore((s) => s.play?.vitals)
  const buffs = usePlayStore(selectBuffs)
  const setOverride = usePlayStore((s) => s.setOverride)
  const character = useScoredCharacter()
  const mods = useModifiers()
  const { dc, attack } = spellNumbers(character, mods)

  const inForce: Record<OverrideStat, number> = {
    speed: mods.speed.total,
    ac: vitals?.ac ?? character.ac,
    hpMax: vitals?.hpMax ?? character.hpMax,
    initiative: initiativeTotal(character, mods),
    spellDc: dc,
    spellAttack: attack
  }
  const why: Record<OverrideStat, string> = {
    ac: partsText(vitalParts(overrides, buffs, 'ac')),
    hpMax: partsText(vitalParts(overrides, buffs, 'hpMax')),
    speed: mods.speed.stoppedBy ?? partsText(mods.speed.parts),
    initiative: partsText(mods.initiative),
    spellDc: partsText(mods.spellDc),
    spellAttack: partsText(mods.spellAttack)
  }
  const show = (stat: OverrideStat, value: number): string => (SIGNED[stat] ? signed(value) : String(value))

  return (
    <section className="spell-level" aria-label="Set your own numbers" data-find={findKey.panel('overrides')}>
      <h2 className="spell-level__title">Set your own numbers</h2>
      <p className="muted">
        Type what a number should be before effects and ability changes: those still apply on top. A new import that changes the sheet's number
        drops yours. Maximum hit points need Enter.
      </p>
      <ul className="override-list">
        {OVERRIDE_STATS.map((stat) => {
          const sheet = sheetNumber(catalog.character, stat)
          const isSet = overrides[stat] !== undefined
          return (
            <li key={stat} className="override-row" data-set={isSet || undefined}>
              <span className="override-row__name">{OVERRIDE_LABEL[stat]}</span>
              <span className="muted">sheet {show(stat, sheet)}</span>
              <CountField
                value={sheet + overrideOffset(overrides, stat)}
                min={OVERRIDE_RANGE[stat].min}
                max={OVERRIDE_RANGE[stat].max}
                label={`Your ${OVERRIDE_LABEL[stat]}`}
                commitOnBlur={stat !== 'hpMax'}
                onCommit={(typed) => setOverride(stat, typed)}
              />
              <span className="override-row__now" title={why[stat] || undefined}>
                now {show(stat, inForce[stat])}
                {why[stat] && <span className="muted"> ({why[stat]})</span>}
              </span>
              {isSet && (
                <button type="button" className="btn btn--action" onClick={() => setOverride(stat, null)} aria-label={`Reset ${OVERRIDE_LABEL[stat]} to the sheet's`}>
                  Reset
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
