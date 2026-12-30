import { findKey } from '@/domain/findKeys'
import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { buffName, modsText, needsChoice, offeredPresets, ownCasting, presetById, type BuffPreset } from '@/domain/buffs'
import { signed } from '@/domain/derived'
import { effectText, overrideTexts } from '@/domain/scoreText'
import { auraBonus } from '@/domain/modifiers'
import { useScoredCharacter } from '@/hooks/useScoredCharacter'
import { selectBuffs, selectConditions, selectHp, selectScoreChanges } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'
import { BuffForm } from './BuffForm'
import { EffectRow } from './EffectRow'

/** Which form is open: none, an empty one, or one filled for a spell the player cast that may be on them. */
type Open = null | 'new' | BuffPreset

/**
 * Everything changing the character's numbers: the Aura of Protection, effects on them (spells, curses, blessings) and ability score
 * changes, with the means to add and end them. A cast cannot know who it was aimed at, so it is offered, never added by itself.
 */
export function EffectsPanel(): React.JSX.Element | null {
  const hp = usePlayStore(selectHp)
  const conditions = usePlayStore(selectConditions)
  const buffs = usePlayStore(selectBuffs)
  const scoreChanges = usePlayStore(selectScoreChanges)
  const scoreEffects = scoreChanges.effects
  // A switched-off item or a typed base score is listed too (they are changed on the Stats tab).
  const overrides = overrideTexts(catalog.character, scoreChanges)
  const offers = usePlayStore(useShallow((s) => (s.play ? offeredPresets(s.play) : [])))
  const addBuff = usePlayStore((s) => s.addBuff)
  const endBuff = usePlayStore((s) => s.endBuff)
  const endScore = usePlayStore((s) => s.endScoreEffect)
  const setStageTab = useUiStore((s) => s.setStageTab)
  const character = useScoredCharacter()
  const [open, setOpen] = useState<Open>(null)
  if (hp === null) return null
  const aura = auraBonus(character, { conditions, vitals: { hp } })
  const weaponName = (id: string | null): string => catalog.character.weapons.find((w) => w.id === id)?.name ?? ''

  return (
    <section className="panel buffs" data-find={findKey.panel('effects')} aria-label="Effects on you">
      <h2 className="panel__title">Effects</h2>
      {aura > 0 && <p className="buffs__aura">Aura of Protection: saves {signed(aura)}</p>}
      {offers.map((preset) => (
        <button key={preset.id} type="button" className="btn btn--action buffs__offer" onClick={() => (needsChoice(preset) ? setOpen(preset) : addBuff(ownCasting(preset)))}>
          {preset.name} is on me
        </button>
      ))}
      {(buffs.length > 0 || scoreEffects.length > 0 || overrides.length > 0) && (
        <ul className="effect-list">
          {buffs.map((buff) => {
            const detail = [modsText(buff.mods), weaponName(buff.weaponId), buff.spellId ? 'your casting' : buff.until, presetById(buff.preset)?.reminder]
              .filter(Boolean)
              .join(' · ')
            return <EffectRow key={buff.id} title={buffName(buff)} detail={detail} onEnd={() => endBuff(buff.id)} />
          })}
          {scoreEffects.map((effect) => (
            <EffectRow key={effect.id} title={effectText(effect)} detail={effect.until ? `Until ${effect.until}` : ''} kind={effect.kind} onEnd={() => endScore(effect.id)} />
          ))}
          {overrides.map((text) => (
            <li key={text} className="effect">
              <span className="effect__text muted">{text}</span>
            </li>
          ))}
        </ul>
      )}
      {open === null ? (
        <div className="buffs__more">
          <button type="button" className="btn" onClick={() => setOpen('new')}>
            Add effect
          </button>
          <button type="button" className="link-button" onClick={() => setStageTab('stats')}>
            Ability scores
          </button>
        </div>
      ) : (
        <BuffForm key={open === 'new' ? 'new' : open.id} offered={open === 'new' ? null : open} onDone={() => setOpen(null)} />
      )}
    </section>
  )
}
