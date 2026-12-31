/**
 * The dice each attack rider adds (2024 rules), by spell id. The sheet's text is not there for most smites, so they are written
 * down here; a test fails when an attack-rider spell is neither here nor in `NO_DAMAGE_RIDERS`.
 */

export type AttackKind = 'melee' | 'ranged' | 'unarmed'

export interface RiderDice {
  /** A smite: chosen one at a time, with the level of the slot behind it. */
  smite: boolean
  sides: number
  /** Dice at the spell's own level, and how many more for each slot level above it. */
  base: number
  perLevel: number
  type: 'radiant' | 'fire' | 'thunder' | 'necrotic' | 'force'
  /** Which attacks can carry it. Divine Favor is for weapons only. */
  on: readonly AttackKind[]
  /** One more die against a Fiend or an Undead. */
  extraVsFiend?: boolean
  note?: string
}

const MELEE: readonly AttackKind[] = ['melee', 'unarmed']
const ANY: readonly AttackKind[] = ['melee', 'ranged', 'unarmed']

export const RIDER_DICE: Readonly<Record<string, RiderDice>> = {
  'spell:divine-smite': { smite: true, sides: 8, base: 2, perLevel: 1, type: 'radiant', on: MELEE, extraVsFiend: true },
  'spell:searing-smite': { smite: true, sides: 6, base: 1, perLevel: 1, type: 'fire', on: MELEE, note: 'The target also takes this fire damage, without the critical doubling, at the start of each of its turns.' },
  'spell:thunderous-smite': { smite: true, sides: 6, base: 2, perLevel: 1, type: 'thunder', on: MELEE },
  'spell:wrathful-smite': { smite: true, sides: 6, base: 1, perLevel: 1, type: 'necrotic', on: MELEE },
  'spell:shining-smite': { smite: true, sides: 6, base: 2, perLevel: 1, type: 'radiant', on: MELEE },
  'spell:hunters-mark': { smite: false, sides: 6, base: 1, perLevel: 0, type: 'force', on: ANY },
  'spell:divine-favor': { smite: false, sides: 4, base: 1, perLevel: 0, type: 'radiant', on: ['melee', 'ranged'] }
}

/** Riders that add no dice. Magic Weapon's bonus reaches the numbers through the effect "is on me". */
export const NO_DAMAGE_RIDERS: readonly string[] = ['spell:magic-weapon']
