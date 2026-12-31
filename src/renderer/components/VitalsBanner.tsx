import { findKey } from '@/domain/findKeys'
import { CONDITION_INFO } from '@/domain/conditions'
import { characterTitle, signed, spellAttackBonus, spellSaveDc } from '@/domain/derived'
import { exhaustionEffect } from '@/domain/exhaustion'
import { sheetScores } from '@/domain/scores'
import { healthState } from '@/domain/vitals'
import { partsText, spellNumbers, vitalParts, type Part } from '@/domain/modifiers'
import { useModifiers } from '@/hooks/useModifiers'
import { useScoredCharacter } from '@/hooks/useScoredCharacter'
import { selectBuffs, selectConditions, selectExhaustion, selectInitiative, selectOverrides, selectConditionSources } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'
import { HeroicInspiration } from './HeroicInspiration'
import { HpControl } from './HpControl'
import { Medallion } from './Medallion'
import { openShownPainting } from './PortraitViewer'

export function VitalsBanner(): React.JSX.Element {
  const vitals = usePlayStore((s) => s.play?.vitals)
  const isDev = usePlayStore((s) => s.isDev)
  const conditions = usePlayStore(selectConditions)
  const exhaustion = usePlayStore(selectExhaustion)
  const initiative = usePlayStore(selectInitiative)
  const view = useUiStore((s) => s.view)
  const openFinder = useUiStore((s) => s.openFinder)
  const toggleSettings = useUiStore((s) => s.toggleSettings)
  const character = useScoredCharacter()
  const mods = useModifiers()
  const buffs = usePlayStore(selectBuffs)
  const overrides = usePlayStore(selectOverrides)
  const sources = usePlayStore(selectConditionSources)
  if (!vitals) return <header className="banner" />
  // The same numbers as the sheet's own scores give, so a changed one can be marked.
  const sheetCharacter = { ...catalog.character, abilities: sheetScores(catalog.character) }
  // Marked when it is not the sheet's own number, saying what moved it.
  const alteredProps = (now: number, sheet: number, parts: readonly Part[]): { 'data-altered'?: true; title?: string } =>
    now === sheet && parts.length === 0
      ? {}
      : { 'data-altered': true, title: [`Sheet: ${sheet}`, partsText(parts)].filter(Boolean).join('. ') }
  const { dc: saveDc, attack: attackBonus } = spellNumbers(character, mods)

  return (
    <header className="banner">
      <Medallion
        className="banner__portrait"
        initiative={initiative}
        down={healthState(vitals.hp, vitals.hpMax) === 'down'}
        emblemClass="banner__emblem"
        emblemAlt="Paladex"
        label={`${character.name}: view portrait`}
        onOpen={openShownPainting}
      />
      <div className="banner__id">
        <h1 className="banner__name">
          {character.name}
          {isDev && <span className="banner__dev">dev profile</span>}
        </h1>
        <div className="banner__line">
          <p className="banner__sub">{characterTitle(character)}</p>
          {(conditions.length > 0 || exhaustion > 0) && (
            <ul className="banner__conditions" aria-label="Conditions">
              {exhaustion > 0 && (
                <li className="banner__condition" title={exhaustionEffect(exhaustion)}>
                  Exhaustion {exhaustion}
                </li>
              )}
              {conditions.map((id) => (
                <li key={id} className="banner__condition" title={[sources[id] && `From ${sources[id]}`, CONDITION_INFO[id].summary].filter(Boolean).join('. ')}>
                  {CONDITION_INFO[id].name}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <HeroicInspiration />
      <HpControl />

      <div className="vital" data-find={findKey.vital('ac')} {...alteredProps(vitals.ac, catalog.character.ac, vitalParts(overrides, buffs, 'ac'))}>
        <span className="vital__value">{vitals.ac}</span>
        <span className="vital__label">Armor</span>
      </div>
      <div className="vital" {...alteredProps(saveDc, spellSaveDc(sheetCharacter), mods.spellDc)}>
        <span className="vital__value">{saveDc}</span>
        <span className="vital__label">Spell save</span>
      </div>
      <div className="vital" {...alteredProps(attackBonus, spellAttackBonus(sheetCharacter), mods.spellAttack)}>
        <span className="vital__value">{signed(attackBonus)}</span>
        <span className="vital__label">Spell attack</span>
      </div>
      <div className="vital" data-find={findKey.vital('proficiency')}>
        <span className="vital__value">{signed(character.proficiencyBonus)}</span>
        <span className="vital__label">Proficiency</span>
      </div>
      <button type="button" className="icon-button" onClick={openFinder} aria-label="Find anything" title="Find anything (Cmd/Ctrl+K)">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 5 5" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-button"
        onClick={() => void window.paladex.toggleCompanion()}
        aria-label="Companion screen"
        title="Companion screen for the table (Shift+Cmd/Ctrl+C)"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="12" rx="1.2" />
          <path d="M8.5 20h7M12 16.5V20" />
          <path d="M7 12.5 10 9l2.5 2.5L15 8.5l2 2.5" strokeWidth="1.3" />
        </svg>
      </button>
      <button
        type="button"
        className="icon-button"
        onClick={toggleSettings}
        aria-label="Settings"
        aria-pressed={view === 'settings'}
        title="Settings (Cmd/Ctrl+,)"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 2.8l1.7 2.4 2.9-.6.9 2.8 2.8.9-.6 2.9 2.4 1.7-2.4 1.7.6 2.9-2.8.9-.9 2.8-2.9-.6L12 21.2l-1.7-2.4-2.9.6-.9-2.8-2.8-.9.6-2.9L2.8 12l2.4-1.7-.6-2.9 2.8-.9.9-2.8 2.9.6z" strokeLinejoin="round" />
        </svg>
      </button>
    </header>
  )
}
