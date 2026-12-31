import type { Catalog } from './catalog'
import { isFace } from './diceEntry'
import { usesLeft } from './cost'

/** A Paladin's Hit Die (2024), and the seeded pool that counts them. */
export const HIT_DIE_SIDES = 10
export const HIT_DICE_COUNTER = 'hit-dice'

export function hitDiceLeft(used: Record<string, number>, catalog: Catalog): number {
  const def = catalog.counterById(HIT_DICE_COUNTER)
  return def ? usesLeft(def, used) : 0
}

/** The rolls that can be spent: real faces, no more of them than there are dice left. */
export function usableDice(faces: readonly number[], left: number): number[] {
  return faces.filter((face) => isFace(face, HIT_DIE_SIDES)).slice(0, left)
}

/** 2024: each die heals its roll plus the Constitution modifier, and never less than 1. */
export const healingOfDie = (face: number, con: number): number => Math.max(1, face + con)

export function hitDiceHealing(faces: readonly number[], con: number): number {
  return faces.reduce((total, face) => total + healingOfDie(face, con), 0)
}
