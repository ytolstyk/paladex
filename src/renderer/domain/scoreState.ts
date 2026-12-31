import { ABILITIES, type ScoreChanges, type ScoreEffect } from '@shared/constants'
import type { PlayState } from '@shared/schema'
import type { Character } from '@shared/types'
import { endsAtRest, type RestKind } from './rests'
import { sum, vitalParts } from './modifiers'
import { derivedAc, derivedHpMax, itemKey, placedKeys } from './scores'

/** What the score changes mean for the play state. The arithmetic is `scores.ts`; the player's actions are `scoreActions.ts`. */

/**
 * The one owner of "maximum hit points and armor class follow the scores, the player's overrides and the active effects" (held to what a save can
 * hold: AC at least 0, a maximum at least 1). Current hit points are held to the new maximum and
 * are never raised when it goes up: getting a maximum back is not healing. Returns the same state when nothing moves.
 */
export function settleVitals(state: PlayState, character: Character): PlayState {
  const hpMax = Math.max(1, derivedHpMax(character, state.scoreChanges) + sum(vitalParts(state.overrides, state.buffs, 'hpMax')))
  const ac = Math.max(0, derivedAc(character, state.scoreChanges) + sum(vitalParts(state.overrides, state.buffs, 'ac')))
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
  return { base, itemsOff, effects, order: cleanOrder(changes.order, character, effects) }
}

/** Keeps each score's arrangement to keys that still exist; a save from before reordering gets the order it was worked out in. */
function cleanOrder(order: ScoreChanges['order'], character: Pick<Character, 'baseAbilities' | 'abilitySets'>, effects: ScoreEffect[]): ScoreChanges['order'] {
  return Object.fromEntries(
    ABILITIES.flatMap((ability) => {
      const keys = placedKeys(character, { effects, order }, ability)
      return keys.length > 0 ? [[ability, keys]] : []
    })
  )
}

/** The changes with a new list of effects. The one way effects are taken off, so an arrangement never keeps a dead id. */
export function withEffects(changes: ScoreChanges, effects: ScoreEffect[]): ScoreChanges {
  const gone = new Set(changes.effects.filter((e) => !effects.includes(e)).map((e) => e.id))
  const order =
    changes.order && (Object.fromEntries(Object.entries(changes.order).map(([ability, keys]) => [ability, keys.filter((k) => !gone.has(k))])) as ScoreChanges['order'])
  return { ...changes, effects, order }
}

export interface Expiry {
  /** The same object when nothing expired, so the score cache keeps its key. */
  changes: ScoreChanges
  expired: ScoreEffect[]
  lasting: ScoreEffect[]
}

/** Which effects a rest ends by itself. */
export function expireScoreEffects(changes: ScoreChanges, rest: RestKind): Expiry {
  const expired = changes.effects.filter((e) => endsAtRest(e.endsOn, rest))
  const lasting = changes.effects.filter((e) => !endsAtRest(e.endsOn, rest))
  return { changes: expired.length > 0 ? withEffects(changes, lasting) : changes, expired, lasting }
}
