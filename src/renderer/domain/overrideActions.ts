import type { OverrideStat } from '@shared/constants'
import type { LogEntry, PlayState } from '@shared/schema'
import { appendLog, type ActionResult } from './actions'
import type { Catalog } from './catalog'
import { isOverrideValue, sheetNumber } from './overrides'
import { settleVitals } from './scoreState'
import { undoKey } from './undo'

/**
 * Set one number by hand, or with null (or the sheet's own number) go back to the sheet's. Maximum hit points and AC follow at once;
 * a maximum below the current hit points caps them, which is not given back, so the toast says it. Null when nothing changes.
 */
export function setOverride(state: PlayState, catalog: Catalog, stat: OverrideStat, value: number | null, now: number): ActionResult | null {
  if (value !== null && !isOverrideValue(stat, value)) return null
  const sheetWas = sheetNumber(catalog.character, stat)
  const next = value === sheetWas ? null : value
  if ((state.overrides[stat]?.value ?? null) === next) return null
  const overrides = { ...state.overrides }
  if (next === null) delete overrides[stat]
  else overrides[stat] = { value: next, sheetWas }
  const entry: LogEntry = { t: now, kind: 'override', stat, ...(next === null ? {} : { amount: next }) }
  const settled = settleVitals({ ...state, overrides }, catalog.character)
  return {
    state: appendLog(settled, entry),
    undo: { kind: 'edit', key: undoKey.override(stat) },
    entry,
    ...(settled.vitals.hp < state.vitals.hp ? { toast: `Hit points ${state.vitals.hp} → ${settled.vitals.hp}` } : {})
  }
}
