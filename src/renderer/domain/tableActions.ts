import {
  CONDITIONS,
  DEATH_SAVE_LIMIT,
  EXHAUSTION_MAX,
  REMEMBERED_FAILURES_LIMIT,
  INITIATIVE_MAX,
  INITIATIVE_MIN,
  BLESS_DICE,
  INSPIRATION_DICE,
  type ConditionId,
  type DeathSaveKind,
  type BlessDie,
  type InspirationDie
} from '@shared/constants'
import type { LogEntry, PlayState } from '@shared/schema'
import { appendCoalescedLog, appendLog, type ActionResult } from './actions'
import type { Catalog } from './catalog'
import { CONDITION_INFO } from './conditions'
import { afterMark, deathStatus, endingToast, tallyOf, toRemember, withTally } from './deathSaves'
import { formatLog } from './log'
import { cleanTarget } from './targets'
import { settleTimers } from './timers'
import { COALESCE_MS, undoKey } from './undo'

/**
 * What a player carries from the table into their own turn: initiative, Bardic and Heroic Inspiration, conditions and death saves (the rolls marked by hand; hit points and rests move them too, in `actions.ts`). Same contract as `actions.ts`
 * (pure, null when there is nothing to do). Manual edits that come in runs (the dial, the die size) coalesce in the log as
 * well as in undo. A rest ends a held Bardic Inspiration (see `takeRest`); Heroic Inspiration is held until it is spent.
 */

/**
 * Set this combat's initiative on the dial, or clear it with null. Anything off the dial (not a whole number from 1 to 25)
 * is refused. A rest does not touch it: it is the table's, not the character's, and the player clears or resets it.
 */
export function setInitiative(state: PlayState, value: number | null, now: number): ActionResult | null {
  if (value !== null && (!Number.isInteger(value) || value < INITIATIVE_MIN || value > INITIATIVE_MAX)) return null
  if (value === state.initiative) return null
  const entry: LogEntry = { t: now, kind: 'initiative', ...(value === null ? {} : { amount: value }) }
  return {
    state: appendCoalescedLog({ ...state, initiative: value }, entry),
    undo: { kind: 'edit', key: undoKey.initiative },
    entry
  }
}

/** Receive Bardic Inspiration (`held` true) or spend it. Has its own toast, since spending one by mistake is easy to do. */
export function setInspirationHeld(state: PlayState, held: boolean, now: number): ActionResult | null {
  if (state.inspiration.held === held) return null
  const entry: LogEntry = { t: now, kind: held ? 'inspiration-gain' : 'inspiration-use', die: state.inspiration.die }
  return {
    state: appendLog({ ...state, inspiration: { ...state.inspiration, held } }, entry),
    undo: { kind: 'toggle' },
    entry,
    toast: formatLog(entry)
  }
}

/** Bless lands on the character (`held` true) or ends. It is marked by hand: the caster may be someone else, and rolling the die does not spend it. */
export function setBlessHeld(state: PlayState, held: boolean, now: number): ActionResult | null {
  if (state.bless.held === held) return null
  const entry: LogEntry = { t: now, kind: held ? 'bless-gain' : 'bless-end', die: state.bless.die }
  return {
    state: appendLog({ ...state, bless: { ...state.bless, held } }, entry),
    undo: { kind: 'toggle' },
    entry,
    toast: formatLog(entry)
  }
}

/** Change the size of the Bless die. Whether it is on is unaffected. */
export function setBlessDie(state: PlayState, die: number, now: number): ActionResult | null {
  const size = BLESS_DICE.find((d): d is BlessDie => d === die)
  if (size === undefined || size === state.bless.die) return null
  const entry: LogEntry = { t: now, kind: 'bless-die', die: size }
  return {
    state: appendCoalescedLog({ ...state, bless: { ...state.bless, die: size } }, entry),
    undo: { kind: 'edit', key: undoKey.blessDie },
    entry
  }
}

/**
 * Gain Heroic Inspiration (`held` true) or spend it on a reroll. There is only ever one, so gaining it while it is held does nothing. A rest does not
 * take it away. Spending has its own toast, since it is easy to do by mistake and the rule is easy to forget.
 */
export function setHeroicInspiration(state: PlayState, held: boolean, now: number): ActionResult | null {
  if (state.heroicInspiration === held) return null
  const entry: LogEntry = { t: now, kind: held ? 'heroic-gain' : 'heroic-use' }
  return {
    state: appendLog({ ...state, heroicInspiration: held }, entry),
    undo: { kind: 'toggle' },
    entry,
    toast: held ? formatLog(entry) : `${formatLog(entry)}: reroll a die you just rolled and keep the new roll`
  }
}

/** Change the size of the inspiration die (a Bard's die grows as they level). Holding it or not is unaffected. */
export function setInspirationDie(state: PlayState, die: number, now: number): ActionResult | null {
  const size = INSPIRATION_DICE.find((d): d is InspirationDie => d === die)
  if (size === undefined || size === state.inspiration.die) return null
  const entry: LogEntry = { t: now, kind: 'inspiration-die', die: size }
  return {
    state: appendCoalescedLog({ ...state, inspiration: { ...state.inspiration, die: size } }, entry),
    undo: { kind: 'edit', key: undoKey.inspirationDie },
    entry
  }
}

/**
 * Put a condition on the character (`on` true) or take it off. Null when it is already so. Only the conditions that include Incapacitated
 * act on anything else: Incapacitated breaks concentration, so it ends (the same automatic rule as dropping to 0 hit points, and the
 * log and toast say so). The rest are notes: nothing is blocked or changed by Frightened or Prone, and a rest never clears one.
 */
export function setCondition(state: PlayState, catalog: Catalog, id: ConditionId, on: boolean, now: number): ActionResult | null {
  if (state.conditions.includes(id) === on) return null
  const info = CONDITION_INFO[id]
  // Filtering the full list (not pushing) keeps the saved list in CONDITIONS order.
  const conditions = CONDITIONS.filter((c) => (c === id ? on : state.conditions.includes(c)))
  const endedSpellId = on && info.incapacitating ? state.concentration : null
  // The name goes with the condition, and the line that ends it says whose it was.
  const { [id]: source, ...conditionSources } = state.conditionSources
  const entry: LogEntry = { t: now, kind: 'condition', condition: id, on, ...(endedSpellId ? { endedSpellId } : {}), ...(!on && source ? { target: source } : {}) }
  return {
    state: appendLog(settleTimers({ ...state, conditions, conditionSources, concentration: endedSpellId ? null : state.concentration }, catalog), entry),
    undo: { kind: 'edit', key: undoKey.condition(id) },
    entry,
    ...(endedSpellId ? { toast: `${info.name}: concentration on ${catalog.nameOf(endedSpellId)} ends` } : {})
  }
}

/**
 * Say who or what caused a condition that is on, or with '' take the name off. Never required. Null when the condition is not on
 * (so a replay without it drops this too) or already says this.
 */
export function setConditionSource(state: PlayState, id: ConditionId, text: string, now: number): ActionResult | null {
  const source = cleanTarget(text)
  if (!state.conditions.includes(id) || (state.conditionSources[id] ?? '') === source) return null
  const conditionSources = { ...state.conditionSources }
  if (source) conditionSources[id] = source
  else delete conditionSources[id]
  const entry: LogEntry = { t: now, kind: 'condition-source', condition: id, ...(source ? { target: source } : {}) }
  // Retyping the same condition's name straight away replaces the line, as the undo step does.
  const last = state.log.at(-1)
  const isRetype = last?.kind === 'condition-source' && last.condition === id && now - last.t <= COALESCE_MS
  const log = isRetype ? state.log.slice(0, -1) : state.log
  return {
    state: appendLog({ ...state, log, conditionSources }, entry),
    undo: { kind: 'edit', key: undoKey.conditionSource(id) },
    entry
  }
}

/**
 * Gain (positive `delta`) or lose levels of exhaustion, held to 0 through `EXHAUSTION_MAX`. Level 6 kills, and the dead cannot
 * concentrate, so reaching it ends concentration. Null when nothing changes. A long rest takes a level off (`takeRest`).
 */
export function setExhaustion(state: PlayState, catalog: Catalog, delta: number, now: number): ActionResult | null {
  if (!Number.isInteger(delta)) return null
  const level = Math.min(EXHAUSTION_MAX, Math.max(0, state.exhaustion + delta))
  if (level === state.exhaustion) return null
  const endedSpellId = level === EXHAUSTION_MAX ? state.concentration : null
  const entry: LogEntry = { t: now, kind: 'exhaustion', amount: level, ...(endedSpellId ? { endedSpellId } : {}) }
  const next = settleTimers({ ...state, exhaustion: level, concentration: endedSpellId ? null : state.concentration }, catalog)
  return {
    state: appendLog(next, entry),
    undo: { kind: 'edit', key: undoKey.exhaustion },
    entry,
    ...(level === EXHAUSTION_MAX ? { toast: formatLog(entry, catalog.nameOf) } : {})
  }
}

/**
 * Mark one more (positive `delta`) or one fewer (negative) death save of one kind, when the character is at 0 hit points, held to 0 through
 * `DEATH_SAVE_LIMIT`. The player rolls at the table and marks the result; a natural 1 is two marks and a natural 20 is healing 1
 * (`adjustHp`), so neither needs a rule here. Null when that changes nothing, or above 0 hit points (where there is nothing to mark). Nothing
 * else is blocked: a tally past its end can still be corrected, and the table's ruling wins. Three successes end the failures (`afterMark`). A
 * failure marked or taken back is remembered for the next fall. A toast only when the mark ends it (stable, or dead).
 */
export function setDeathSave(state: PlayState, save: DeathSaveKind, delta: number, now: number): ActionResult | null {
  if (state.vitals.hp > 0 || !Number.isInteger(delta)) return null
  const before = tallyOf(state.deathSaves, save)
  const count = Math.min(DEATH_SAVE_LIMIT, Math.max(0, before + delta))
  if (count === before) return null
  const deathSaves = afterMark(withTally(state.deathSaves, save, count))
  const rememberedFailures = save === 'failure' ? toRemember(count) : state.rememberedFailures
  const entry: LogEntry = { t: now, kind: 'death-save', save, on: count > before, amount: count }
  const ending = endingToast(deathStatus(0, state.deathSaves), deathStatus(0, deathSaves))
  return {
    state: appendLog({ ...state, deathSaves, rememberedFailures }, entry),
    undo: { kind: 'edit', key: undoKey.deathSave(save) },
    entry,
    ...(ending ? { toast: ending } : {})
  }
}

/** Whether the failures of a fall count again at the next one. It never touches the marks themselves: it is read when the character goes down. */
export function setCarryDeathFailures(state: PlayState, on: boolean, now: number): ActionResult | null {
  if (state.carryDeathFailures === on) return null
  const entry: LogEntry = { t: now, kind: 'death-save-carry', on }
  return {
    state: appendLog({ ...state, carryDeathFailures: on }, entry),
    undo: { kind: 'edit', key: undoKey.deathSaveCarry },
    entry
  }
}

/**
 * Correct the failures remembered from the last fall, above 0 hit points (at 0 the tally itself is what is marked). Never a full row. Its own
 * step kind, so a history correction can never turn a memory into a roll or back. Null when that changes nothing.
 */
export function setRememberedFailures(state: PlayState, delta: number, now: number): ActionResult | null {
  if (state.vitals.hp <= 0 || !Number.isInteger(delta)) return null
  const before = state.rememberedFailures
  const count = Math.min(REMEMBERED_FAILURES_LIMIT, Math.max(0, before + delta))
  if (count === before) return null
  const entry: LogEntry = { t: now, kind: 'death-save', save: 'failure', on: count > before, amount: count }
  return {
    state: appendLog({ ...state, rememberedFailures: count }, entry),
    undo: { kind: 'edit', key: undoKey.rememberedFailures },
    entry
  }
}
