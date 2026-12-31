// Relative: kept loadable without the Vite aliases, like the other rule files.
import { OVERRIDE_RANGE, OVERRIDE_STATS, type OverrideStat, type Overrides } from '../../shared/constants'
import type { Character } from '@shared/types'
import { initiativeModifier, spellAttackBonus, spellSaveDc } from './derived'
import { sheetScores } from './scores'

/**
 * Numbers set by hand. The player types what a number should be normally, before effects and ability changes; what is applied is
 * the difference from the sheet's own number (`overrideOffset`), so a later curse, item or effect still moves it. The offset is
 * added by `modifiersOf` (speed, initiative, spell numbers) and `settleVitals` (AC, maximum hit points).
 */

export const OVERRIDE_LABEL: Record<OverrideStat, string> = {
  speed: 'Speed (ft)',
  ac: 'Armor class',
  hpMax: 'Maximum hit points',
  initiative: 'Initiative modifier',
  spellDc: 'Spell save DC',
  spellAttack: 'Spell attack'
}

/** The name of the part an override adds to a number, in tooltips. */
export const OVERRIDE_PART_LABEL = 'Set by you'

/** The sheet's own number: its ability scores, no effects. */
export function sheetNumber(character: Character, stat: OverrideStat): number {
  const scored = { ...character, abilities: sheetScores(character) }
  switch (stat) {
    case 'speed':
      return character.speed
    case 'ac':
      return character.ac
    case 'hpMax':
      return character.hpMax
    case 'initiative':
      return initiativeModifier(scored)
    case 'spellDc':
      return spellSaveDc(scored)
    case 'spellAttack':
      return spellAttackBonus(scored)
  }
}

export function overrideOffset(overrides: Overrides, stat: OverrideStat): number {
  const override = overrides[stat]
  return override ? override.value - override.sheetWas : 0
}

export const isOverrideValue = (stat: OverrideStat, value: number): boolean =>
  Number.isInteger(value) && value >= OVERRIDE_RANGE[stat].min && value <= OVERRIDE_RANGE[stat].max

/** Drop what a re-imported sheet has overtaken. */
export function cleanOverrides(overrides: Overrides, character: Character): Overrides {
  return Object.fromEntries(
    OVERRIDE_STATS.flatMap((stat) => {
      const override = overrides[stat]
      return override && override.sheetWas === sheetNumber(character, stat) ? [[stat, override]] : []
    })
  )
}
