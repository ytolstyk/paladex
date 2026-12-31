import { OTHER_CONCENTRATION } from '@shared/constants'
import { createInitialPlayState } from '@shared/initial'
import type { PlayState } from '@shared/schema'
import type { Catalog } from './catalog'
import { settleDeathSaves } from './deathSaves'
import { cleanOverrides } from './overrides'
import { isChoosable } from './prepared'
import { cleanBuffs } from './buffState'
import { cleanScoreChanges, settleVitals } from './scoreState'
import { clamp, clampUsed } from './slots'
import { settleTimers } from './timers'

export interface Reconciled {
  state: PlayState
  /** True when anything had to be repaired, so the caller can write the fixed state back to disk. */
  repaired: boolean
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Make a saved state agree with the current catalog. A save outlives the seed it was made against
 * (a re-import, a level-up, a removed spell), so every reference is checked rather than trusted:
 * slot/counter usage is clamped, unknown ids (prepared, favorites, roles, timers) are dropped, and maximum hit points and armor class follow the
 * seed and the player's score changes (`settleVitals`).
 */
export function reconcile(saved: PlayState, catalog: Catalog): Reconciled {
  const slotsUsed = clampUsed(catalog.slotCapacity, saved.slotsUsed)

  const counters: Record<string, number> = {}
  for (const def of catalog.counters) {
    const used = saved.counters[def.id]
    if (used !== undefined) counters[def.id] = Math.min(used, def.max)
  }

  const prepared = saved.prepared.filter((id, i, all) => {
    const spell = catalog.spellById(id)
    return spell !== undefined && isChoosable(spell) && all.indexOf(id) === i
  })

  const favorites = saved.favorites.filter((id, i, all) => catalog.spellById(id) !== undefined && all.indexOf(id) === i)

  const concentration = saved.concentration && (saved.concentration === OTHER_CONCENTRATION || catalog.spellById(saved.concentration)) ? saved.concentration : null
  const roleOverrides = Object.fromEntries(Object.entries(saved.roleOverrides).filter(([id]) => catalog.spellById(id)))

  // The top of the range is `settleVitals`'s to hold: the maximum depends on the scores, not just the seed.
  const vitals = { ...saved.vitals, hp: Math.max(0, saved.vitals.hp), tempHp: Math.max(0, saved.vitals.tempHp) }
  const scoreChanges = cleanScoreChanges(saved.scoreChanges, catalog.character)
  const buffs = cleanBuffs(saved.buffs, catalog)
  const overrides = cleanOverrides(saved.overrides, catalog.character)
  const healingItems = saved.healingItems.filter((item, i, all) => all.findIndex((other) => other.id === item.id) === i)
  // A name belongs to a condition that is on; in the list's order, so a repaired save compares equal.
  const conditionSources = Object.fromEntries(saved.conditions.flatMap((id) => (saved.conditionSources[id] ? [[id, saved.conditionSources[id]]] : [])))
  const settled = settleVitals({ ...saved, overrides, conditionSources, healingItems, buffs, slotsUsed, counters, prepared, favorites, concentration, roleOverrides, vitals, scoreChanges }, catalog.character)

  // Timers for a spell that is gone, a second one for the same spell, or a concentration spell no longer concentrated on, are dropped.
  // Death saves only exist at 0 hit points: a sheet with hit points and marks (hand-edited, or a re-seed that raised the hit points) loses them.
  const state = settleTimers(settleDeathSaves(settled), catalog)
  return { state, repaired: !sameJson(state, saved) }
}

/** First-launch state for a catalog: fully rested except seeded counters, then through the same checks as a loaded save. */
export function seedPlayState(catalog: Catalog, now: number): PlayState {
  const fresh = createInitialPlayState(
    {
      hpMax: catalog.character.hpMax,
      ac: catalog.character.ac,
      counters: catalog.counters,
      seededUsed: catalog.seededUsed,
      prepared: catalog.preparedSeed
    },
    now
  )
  return reconcile(fresh, catalog).state
}
