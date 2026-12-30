import {
  ABILITIES,
  ABILITY_NAMES,
  MAX_SCORE_EFFECTS,
  SCORE_EFFECT_KINDS,
  SCORE_LABEL_MAX,
  SCORE_MAX,
  SCORE_UNTIL_MAX,
  SCORE_VALUE_MIN,
  type ScoreChanges,
  type ScoreEffect
} from '@shared/constants'
import type { LogEntry, PlayState } from '@shared/schema'
import type { AbilityId } from '@shared/types'
import { appendLog, type ActionResult } from './actions'
import type { Catalog } from './catalog'
import { sameValue } from './equal'
import { arranged, breakdownOf, itemKey, itemKeysFor, scoresOf, stackKeys } from './scores'
import { settleVitals, withEffects } from './scoreState'
import { effectEntry } from './scoreText'

/**
 * Temporary changes to ability scores: curses and blessings, items, a corrected base. Same contract as `actions.ts` (pure, null
 * when there is nothing to do). Every one of them ends in `settleVitals`, since Constitution moves the hit point maximum.
 */

export const isScoreValue = (value: number): boolean => Number.isInteger(value) && value >= SCORE_VALUE_MIN && value <= SCORE_MAX

/** What the change did, for the toast: the score before and after, and the hit points when Constitution moved them. */
function changeToast(before: PlayState, after: PlayState, catalog: Catalog, ability: AbilityId, cause: string): string {
  const from = scoresOf(catalog.character, before.scoreChanges)[ability]
  const to = scoresOf(catalog.character, after.scoreChanges)[ability]
  const name = ABILITY_NAMES[ability]
  const suffix = cause ? ` (${cause})` : ''
  const notes = [from === to ? `${name} stays ${to}${suffix}` : `${name} ${from} → ${to}${suffix}`]
  if (before.vitals.hpMax !== after.vitals.hpMax) notes.push(`Maximum hit points ${before.vitals.hpMax} → ${after.vitals.hpMax}`)
  if (after.vitals.hp < before.vitals.hp) notes.push(`Hit points capped at ${after.vitals.hp}; getting the maximum back will not heal them`)
  return notes.join('. ')
}

function commitChange(state: PlayState, catalog: Catalog, scoreChanges: ScoreChanges, entry: LogEntry & { ability: AbilityId }): ActionResult {
  const next = settleVitals({ ...state, scoreChanges }, catalog.character)
  return {
    state: appendLog(next, entry),
    undo: { kind: 'toggle' },
    entry,
    toast: changeToast(state, next, catalog, entry.ability, entry.label ?? '')
  }
}

/** `changes` with the effect applied before the score's first sheet item, so that item overrides it. Unchanged with no item. */
function placeBeforeItems(changes: ScoreChanges, catalog: Catalog, { id, ability }: ScoreEffect): ScoreChanges {
  const keys = stackKeys(catalog.character, changes, ability).filter((k) => k !== id)
  const items = new Set(itemKeysFor(catalog.character, ability))
  const at = keys.findIndex((k) => items.has(k))
  return at < 0 ? changes : arranged(changes, ability, [...keys.slice(0, at), id, ...keys.slice(at)])
}

/**
 * Put a temporary effect on a score. It applies after everything already there, unless `isCancelledByItem` says a worn item cancels it
 * (placed in the same step, so hit points are never capped on the way there). Refused when its value is out of range, its id is
 * taken or there are already too many.
 */
export function addScoreEffect(state: PlayState, catalog: Catalog, effect: ScoreEffect, now: number, isCancelledByItem = false): ActionResult | null {
  const { effects } = state.scoreChanges
  if (!ABILITIES.includes(effect.ability) || !SCORE_EFFECT_KINDS.includes(effect.kind) || !isScoreValue(effect.value)) return null
  if (effects.length >= MAX_SCORE_EFFECTS || effects.some((e) => e.id === effect.id)) return null
  // Held to the schema's limits here, so a long name can never make the main process refuse the save.
  const clean: ScoreEffect = {
    ...effect,
    label: effect.label.trim().slice(0, SCORE_LABEL_MAX),
    until: effect.until.trim().slice(0, SCORE_UNTIL_MAX)
  }
  const added = { ...state.scoreChanges, effects: [...effects, clean] }
  return commitChange(state, catalog, isCancelledByItem ? placeBeforeItems(added, catalog, clean) : added, effectEntry(clean, true, now))
}

/** The effect is over (restored, or the item taken off). Hit points it capped stay capped: Undo is how a mistake is taken back. */
export function endScoreEffect(state: PlayState, catalog: Catalog, id: string, now: number): ActionResult | null {
  const effect = state.scoreChanges.effects.find((e) => e.id === id)
  if (!effect) return null
  const effects = state.scoreChanges.effects.filter((e) => e.id !== id)
  return commitChange(state, catalog, withEffects(state.scoreChanges, effects), effectEntry(effect, false, now))
}

/** Type a base score over the sheet's, or go back to the sheet's (`null`, or the sheet's own number). */
export function setScoreBase(state: PlayState, catalog: Catalog, ability: AbilityId, value: number | null, now: number): ActionResult | null {
  if (!ABILITIES.includes(ability) || (value !== null && !isScoreValue(value))) return null
  const { base: currentBase, sheetBase } = breakdownOf(catalog.character, state.scoreChanges, ability)
  const nextBase = value ?? sheetBase
  if (nextBase === currentBase) return null
  const base = { ...state.scoreChanges.base }
  const isOverride = nextBase !== sheetBase
  if (isOverride) base[ability] = { value: nextBase, sheetWas: sheetBase }
  else delete base[ability]
  const entry = { t: now, kind: 'score', ability, mode: 'base', on: isOverride, amount: nextBase } as const
  return commitChange(state, catalog, { ...state.scoreChanges, base }, entry)
}

/** Switch a score-setting item on the sheet off (unattuned, lost, suppressed) or back on. */
export function setScoreItem(state: PlayState, catalog: Catalog, key: string, on: boolean, now: number): ActionResult | null {
  const item = catalog.character.abilitySets.find((i) => itemKey(i) === key)
  const off = state.scoreChanges.itemsOff
  const isOn = !off.includes(key)
  if (!item || isOn === on) return null
  const itemsOff = on ? off.filter((k) => k !== key) : [...off, key]
  const entry = { t: now, kind: 'score', ability: item.ability, mode: 'item', on, amount: item.value, label: item.source.slice(0, SCORE_LABEL_MAX) } as const
  return commitChange(state, catalog, { ...state.scoreChanges, itemsOff }, entry)
}

/** Apply a score's effects and items in the player's order. The whole stack, so a replay cannot move the wrong one. */
export function setScoreOrder(state: PlayState, catalog: Catalog, ability: AbilityId, order: readonly string[], now: number): ActionResult | null {
  if (!ABILITIES.includes(ability)) return null
  const keys = stackKeys(catalog.character, arranged(state.scoreChanges, ability, [...order]), ability)
  if (sameValue(keys, stackKeys(catalog.character, state.scoreChanges, ability))) return null
  const next = arranged(state.scoreChanges, ability, keys)
  const entry = { t: now, kind: 'score', ability, mode: 'order', on: true, amount: breakdownOf(catalog.character, next, ability).score } as const
  return commitChange(state, catalog, next, entry)
}
