// Relative: kept loadable without the Vite aliases, like the other rule files.
import { ABILITIES, type BuffStat, type ConditionId, type OverrideStat, type Overrides } from '../../shared/constants'
import type { PlayState } from '@shared/schema'
import type { AbilityId, ScoredCharacter } from '@shared/types'
import { CONDITION_INFO } from './conditions'
import { buffName } from './buffs'
import { abilityMod, initiativeModifier, signed, spellAttackBonus, spellSaveDc } from './derived'
import { overrideOffset, OVERRIDE_PART_LABEL } from './overrides'
import { exhaustionPenalty, SPEED_FEET_PER_LEVEL } from './exhaustion'

/**
 * Everything that moves a number away from the sheet's base one, as named parts: the player's own numbers, active effects, the Aura of Protection, exhaustion
 * and the conditions that stop movement. The one source for all of them, so nothing is counted twice; a shown number is its base
 * plus `sum` of its parts. Ability scores are settled first (`scores.ts`), and AC and maximum hit points by `settleVitals`.
 */

export interface Part {
  label: string
  value: number
}

export const sum = (parts: readonly Part[]): number => parts.reduce((total, part) => total + part.value, 0)

/** "Shield of Faith +2, Exhaustion -4". Empty without parts. */
export const partsText = (parts: readonly Part[]): string => parts.map((p) => `${p.label} ${signed(p.value)}`).join(', ')

type Buffs = PlayState['buffs']

/** What the player's own number adds to one stat, as a part like any other. */
export function overrideParts(overrides: Overrides, stat: OverrideStat): Part[] {
  const value = overrideOffset(overrides, stat)
  return value === 0 ? [] : [{ label: OVERRIDE_PART_LABEL, value }]
}

/** What the effects add to one number. */
export function buffParts(buffs: Buffs, stat: BuffStat, weaponId?: string): Part[] {
  // A chosen weapon narrows only the weapon numbers: the same effect's AC or saves apply as usual.
  const weaponStat = stat === 'attack' || stat === 'damage'
  return buffs.flatMap((buff) =>
    weaponStat && buff.weaponId !== null && buff.weaponId !== weaponId ? [] : buff.mods.filter((m) => m.stat === stat).map((m) => ({ label: buffName(buff), value: m.value }))
  )
}

/** Everything added to the sheet's AC or maximum hit points, after the ability scores: what `settleVitals` sums and tooltips name. */
export function vitalParts(overrides: Overrides, buffs: Buffs, stat: 'ac' | 'hpMax'): Part[] {
  return [...overrideParts(overrides, stat), ...buffParts(buffs, stat)]
}

export function spellDcParts(overrides: Overrides, buffs: Buffs): Part[] {
  return [...overrideParts(overrides, 'spellDc'), ...buffParts(buffs, 'spellDc')]
}

/** The initiative modifier as it stands: what the dice add, and what every place shows. */
export function initiativeTotal(character: Pick<ScoredCharacter, 'abilities'>, mods: Pick<Modifiers, 'initiative'>): number {
  return initiativeModifier(character) + sum(mods.initiative)
}

/** Paladin level at which the aura arrives. */
export const AURA_LEVEL = 6

const incapacitated = (conditions: readonly ConditionId[]): boolean => conditions.some((id) => CONDITION_INFO[id].incapacitating)

/** Aura of Protection: the Charisma modifier (at least 1) to saving throws. Off while Incapacitated, which 0 hit points is. */
export function auraBonus(character: Pick<ScoredCharacter, 'className' | 'level' | 'abilities'>, play: { conditions: readonly ConditionId[]; vitals: { hp: number } }): number {
  if (character.className !== 'Paladin' || character.level < AURA_LEVEL || play.vitals.hp <= 0 || incapacitated(play.conditions)) return 0
  return Math.max(1, abilityMod(character.abilities.cha))
}


export interface SaveTag {
  kind: 'auto-fail' | 'disadvantage'
  /** The condition that does it. */
  cause: string
}

export const saveTagText = (tag: SaveTag): string => `${tag.kind === 'auto-fail' ? 'Fails automatically' : 'Disadvantage'}: ${tag.cause}`

/** What a condition does to a saving throw that no number can say. */
export function saveTag(ability: AbilityId, conditions: readonly ConditionId[]): SaveTag | null {
  if (ability !== 'str' && ability !== 'dex') return null
  const failing = conditions.find((id) => CONDITION_INFO[id].failsStrDexSaves)
  if (failing) return { kind: 'auto-fail', cause: CONDITION_INFO[failing].name }
  const hindering = ability === 'dex' ? conditions.find((id) => CONDITION_INFO[id].hindersDexSaves) : undefined
  return hindering ? { kind: 'disadvantage', cause: CONDITION_INFO[hindering].name } : null
}

export interface Modifiers {
  saves: Record<AbilityId, Part[]>
  /** A death save: what applies to every saving throw, with no ability behind it. */
  deathSave: Part[]
  /** Ability checks: skills and initiative. Passive scores are not rolls and take none of it (our ruling). */
  checks: Part[]
  /** The initiative roll: `checks` and the player's own modifier. */
  initiative: Part[]
  spellAttack: Part[]
  spellDc: Part[]
  unarmed: Part[]
  weaponAttack(weaponId: string): Part[]
  weaponDamage(weaponId: string): Part[]
  speed: { total: number; parts: Part[]; stoppedBy: string | null }
}

/** What of the play state moves numbers. Only whether hit points are above 0 matters, so that is all a caller need give. */
export interface ModifierPlay {
  buffs: Buffs
  conditions: readonly ConditionId[]
  exhaustion: number
  overrides: Overrides
  vitals: { hp: number }
}

/** The spell save DC and spell attack bonus as they stand, for every place that shows them. */
export function spellNumbers(
  character: Pick<ScoredCharacter, 'abilities' | 'proficiencyBonus' | 'spellcastingAbility'>,
  mods: Pick<Modifiers, 'spellDc' | 'spellAttack'>
): { dc: number; attack: number } {
  return { dc: spellSaveDc(character) + sum(mods.spellDc), attack: spellAttackBonus(character) + sum(mods.spellAttack) }
}

/** Nothing on the character: the sheet's own numbers. For tests, and for saying on purpose that a number is a base one. */
export const NO_MODIFIERS: Modifiers = {
  saves: { str: [], dex: [], con: [], int: [], wis: [], cha: [] },
  deathSave: [],
  checks: [],
  initiative: [],
  spellAttack: [],
  spellDc: [],
  unarmed: [],
  weaponAttack: () => [],
  weaponDamage: () => [],
  speed: { total: 0, parts: [], stoppedBy: null }
}

export function modifiersOf(character: Pick<ScoredCharacter, 'className' | 'level' | 'abilities' | 'speed'>, play: ModifierPlay): Modifiers {
  const { buffs, conditions, exhaustion, overrides } = play
  const tired: Part[] = exhaustion > 0 ? [{ label: 'Exhaustion', value: -exhaustionPenalty(exhaustion) }] : []
  const aura = auraBonus(character, play)
  const everySave: Part[] = [...(aura > 0 ? [{ label: 'Aura of Protection', value: aura }] : []), ...buffParts(buffs, 'saves'), ...tired]
  const saves = Object.fromEntries(ABILITIES.map((id) => [id, [...everySave, ...buffParts(buffs, `save-${id}`)]])) as Record<AbilityId, Part[]>

  const speedParts: Part[] = [...overrideParts(overrides, 'speed'), ...buffParts(buffs, 'speed'), ...(exhaustion > 0 ? [{ label: 'Exhaustion', value: -SPEED_FEET_PER_LEVEL * exhaustion }] : [])]
  const stopper = conditions.find((id) => CONDITION_INFO[id].stopsSpeed)

  return {
    saves,
    deathSave: everySave,
    checks: tired,
    initiative: [...overrideParts(overrides, 'initiative'), ...tired],
    spellAttack: [...overrideParts(overrides, 'spellAttack'), ...buffParts(buffs, 'spellAttack'), ...tired],
    spellDc: spellDcParts(overrides, buffs),
    unarmed: tired,
    weaponAttack: (weaponId) => [...buffParts(buffs, 'attack', weaponId), ...tired],
    weaponDamage: (weaponId) => buffParts(buffs, 'damage', weaponId),
    speed: {
      total: stopper ? 0 : Math.max(0, character.speed + sum(speedParts)),
      parts: speedParts,
      stoppedBy: stopper ? CONDITION_INFO[stopper].name : null
    }
  }
}
