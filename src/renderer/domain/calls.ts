import type { BlessDie, Buff, ConditionId, DeathSaveKind, HealingItem, HealingItemSpec, InspirationDie, OverrideStat, ScoreEffect, TurnStep } from '@shared/constants'
import type { LogEntry } from '@shared/schema'
import type { AbilityId, Payment } from '@shared/types'
import type { ItemUse } from './healingItems'
import type { RestKind } from './rests'

// Leaf types only (no value imports), so `undo.ts` can know a `Step` without depending on the actions that make one.

/**
 * One thing the player did, as data. Every state change the store makes is one of these (the store's `dispatch` is the only action writer; undo and history corrections are the others),
 * so a history can be run again from an earlier state, with a step removed or changed. A new action needs a kind here and a row in each
 * table keyed by `Call['type']` (`RUNNERS` and `DROP_REASON` in `steps.ts`, `EDIT_RULES` in `stepEdit.ts`): the compiler insists on all three.
 *
 * Toggles carry the value they set (`on`), not "flip": a replay after an earlier step was removed must not turn "unprepare" into "prepare".
 * Amounts are what was asked for; the log entry holds what happened (a heal is capped at maximum hit points).
 */
export type Call =
  /** `requested` is set only when the player picked that payment (the upcast stepper). Left out, a replay pays the way the card would now. */
  | { type: 'cast'; spellId: string; requested?: Payment }
  | { type: 'slot'; level: number; direction: 'spend' | 'restore' }
  /** The turn length in force when it was pressed: a setting that lives outside the play state. */
  | { type: 'newTurn'; turnSeconds: number }
  | { type: 'endTimer'; spellId: string }
  | { type: 'turnStep'; step: TurnStep; on: boolean }
  | { type: 'feature'; featureId: string; amount: number }
  | { type: 'prepared'; spellId: string; on: boolean }
  | { type: 'favorite'; spellId: string; on: boolean }
  | { type: 'counter'; counterId: string; delta: number }
  | { type: 'hp'; delta: number }
  /** Hit points typed in as a number: exact, held to 0 and the maximum (a correction, not damage or healing). */
  | { type: 'hpSet'; value: number }
  /** Temporary hit points typed in: they replace what is there (2024: they never add up), and 0 ends them. */
  | { type: 'tempHpSet'; value: number }
  /** `hitDice`: the faces rolled for the Hit Dice spent on a short rest, so a replay heals the same. */
  | { type: 'rest'; kind: RestKind; hitDice?: number[] }
  | { type: 'itemAdd'; item: HealingItem }
  | { type: 'itemEdit'; id: string; spec: HealingItemSpec }
  | { type: 'itemRemove'; id: string }
  | { type: 'itemCount'; id: string; delta: number }
  | ({ type: 'itemUse' } & ItemUse)
  | { type: 'initiative'; value: number | null }
  | { type: 'inspirationHeld'; held: boolean }
  | { type: 'inspirationDie'; die: InspirationDie }
  | { type: 'heroicInspiration'; held: boolean }
  | { type: 'blessHeld'; held: boolean }
  | { type: 'blessDie'; die: BlessDie }
  | { type: 'condition'; id: ConditionId; on: boolean }
  /** Who caused a condition that is on; '' clears it. */
  | { type: 'conditionSource'; id: ConditionId; source: string }
  /** `value` null goes back to the sheet's number. */
  | { type: 'override'; stat: OverrideStat; value: number | null }
  /** A change in levels, like `deathSave`, so a replay without an earlier step counts from what is then marked. */
  | { type: 'exhaustion'; delta: number }
  | { type: 'concentrate'; spellId: string }
  /** Who one casting is on (`at`: when it was cast or marked). An empty `target` clears it. */
  | { type: 'target'; spellId: string; at: number | null; target: string }
  /** A change to one tally, like `hp` and `counter` (clamped to the tally), so removing an earlier step in a replay leaves the later ones counting from what is then marked. */
  | { type: 'deathSave'; save: DeathSaveKind; delta: number }
  | { type: 'rememberedFailures'; delta: number }
  | { type: 'carryDeathFailures'; on: boolean }
  /** Carries the whole effect, id included, so a replay adds the same one. */
  | { type: 'scoreEffect'; effect: ScoreEffect; cancelledByItem?: true }
  | { type: 'scoreOrder'; ability: AbilityId; order: string[] }
  | { type: 'scoreEffectEnd'; id: string }
  /** Carries the whole effect, id included, so a replay adds the same one. */
  | { type: 'buffAdd'; buff: Buff }
  | { type: 'buffEnd'; id: string }
  /** `value` null goes back to the sheet's base score. */
  | { type: 'scoreBase'; ability: AbilityId; value: number | null }
  | { type: 'scoreItem'; key: string; on: boolean }
  /** The spell whose concentration was dropped: a replay where that is no longer the concentration does nothing, never ends another. */
  | { type: 'dropConcentration'; spellId: string }

export type CallOf<K extends Call['type']> = Extract<Call, { type: K }>

/** A call that happened. `id` is stable for the session (a replay keeps it), `t` is when, `entry` is the log line it produced. */
export interface Step {
  id: number
  call: Call
  t: number
  entry: LogEntry
}

/** Why a step did nothing on a replay: its work was already done or its cause is gone (harmless), or it really cannot happen now. */
export type DropReason = 'no-longer-needed' | 'no-longer-possible'
