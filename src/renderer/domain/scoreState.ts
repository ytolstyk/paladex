import { ABILITIES, type ScoreChanges, type ScoreEffect } from '@shared/constants'
import type { PlayState } from '@shared/schema'
import type { Character } from '@shared/types'
import type { RestKind } from './rests'
import { derivedAc, derivedHpMax, itemKey } from './scores'

/** What the score changes mean for the play state. The arithmetic is `scores.ts`; the player's actions are `scoreActions.ts`. */

/**
 * The one owner of "maximum hit points and armor class follow the scores". Current hit points are held to the new maximum and
 * are never raised when it goes up: getting a maximum back is not healing. Returns the same state when nothing moves.
 */
export function settleVitals(state: PlayState, character: Character): PlayState {
  const hpMax = derivedHpMax(character, state.scoreChanges)
  const ac = derivedAc(character, state.scoreChanges)
  const hp = Math.min(state.vitals.hp, hpMax)
  const { vitals } = state
  if (hpMax === vitals.hpMax && ac === vitals.ac && hp === vitals.hp) return state
  return { ...state, vitals: { ...vitals, hpMax, ac, hp } }
}

/** Drop what a re-imported sheet has overtaken: a base override for a score that has since changed, and items no longer there. */
export function cleanScoreChanges(changes: ScoreChanges, character: Pick<Character, 'baseAbilities' | 'abilitySets'>): ScoreChanges {
  const base = Object.fromEntries(
    ABILITIES.flatMap((id) => {
      const override = changes.base[id]
      return override && override.sheetWas === character.baseAbilities[id] ? [[id, override]] : []
    })
  ) as ScoreChanges['base']
  const known = new Set(character.abilitySets.map(itemKey))
  const itemsOff = changes.itemsOff.filter((key, i, all) => known.has(key) && all.indexOf(key) === i)
  const effects = changes.effects.filter((e, i, all) => all.findIndex((other) => other.id === e.id) === i)
  return { base, itemsOff, effects }
}

/** A long rest also ends what a short rest would. */
const endsWithRest = ({ endsOn }: ScoreEffect, rest: RestKind): boolean => endsOn === 'short' || (rest === 'long' && endsOn === 'long')

export interface Expiry {
  /** The same object when nothing expired, so the score cache keeps its key. */
  changes: ScoreChanges
  expired: ScoreEffect[]
  lasting: ScoreEffect[]
}

/** Which effects a rest ends by itself. */
export function expireScoreEffects(changes: ScoreChanges, rest: RestKind): Expiry {
  const expired = changes.effects.filter((e) => endsWithRest(e, rest))
  const lasting = changes.effects.filter((e) => !endsWithRest(e, rest))
  return { changes: expired.length > 0 ? { ...changes, effects: lasting } : changes, expired, lasting }
}
