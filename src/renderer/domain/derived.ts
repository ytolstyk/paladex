// Relative: the seed script loads this file and cannot resolve the alias at runtime.
import { SAVE_DC_BASE, SAVE_DC_SLOT } from '../../shared/constants'
import type { Character, Feature, ScoredCharacter } from '@shared/types'

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2)
}

/** Proficiency bonus by character level (+2 at 1-4, +3 at 5-8, ...). */
export function proficiencyForLevel(level: number): number {
  return Math.ceil(level / 4) + 1
}

/** Initiative is a Dexterity check, so its modifier is Dexterity's. A later flat bonus (the Alert feat, say) joins here. */
export function initiativeModifier(c: Pick<ScoredCharacter, 'abilities'>): number {
  return abilityMod(c.abilities.dex)
}

export function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`
}

/** 8 + proficiency + casting ability modifier. */
export function spellSaveDc(c: Pick<ScoredCharacter, 'abilities' | 'proficiencyBonus' | 'spellcastingAbility'>): number {
  return SAVE_DC_BASE + c.proficiencyBonus + abilityMod(c.abilities[c.spellcastingAbility])
}

/** A feature that forces a save prints its DC as `{dc}` in the seed: fill it from the current score. */
export function withSaveDc(
  feature: Feature,
  c: Pick<ScoredCharacter, 'abilities' | 'proficiencyBonus' | 'spellcastingAbility'>,
  spellDcBonus: number
): Feature {
  if (!feature.saveDcAbility) return feature
  // An effect on the spell save DC moves the features that use it, not ones saved against another score (Breath Weapon).
  const bonus = feature.saveDcAbility === c.spellcastingAbility ? spellDcBonus : 0
  const dc = String(SAVE_DC_BASE + c.proficiencyBonus + abilityMod(c.abilities[feature.saveDcAbility]) + bonus)
  const fill = (text: string): string => text.replaceAll(SAVE_DC_SLOT, dc)
  return {
    ...feature,
    ...(feature.tag ? { tag: fill(feature.tag) } : {}),
    ...(feature.description ? { description: fill(feature.description) } : {})
  }
}

export function spellAttackBonus(c: Pick<ScoredCharacter, 'abilities' | 'proficiencyBonus' | 'spellcastingAbility'>): number {
  return c.proficiencyBonus + abilityMod(c.abilities[c.spellcastingAbility])
}

/** Concentration save DC after taking damage: max(10, floor(damage / 2)). */
export function concentrationDc(damage: number): number {
  return Math.max(10, Math.floor(damage / 2))
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']
/** Spell level as a Roman numeral (0 -> "Cantrips" is handled by callers). */
export function roman(level: number): string {
  return ROMAN[level] ?? String(level)
}

/** "Dragonborn Paladin 5, Oath of Vengeance": the line under the name. */
export function characterTitle(c: Pick<Character, 'race' | 'className' | 'level' | 'subclass'>): string {
  return `${c.race} ${c.className} ${c.level}, ${c.subclass}`
}
