import type { PlayState } from '@shared/schema'
import type { Payment } from '@shared/types'
import type { ConditionId, DeathSaveKind, TurnStep } from '@shared/constants'
import * as actions from './actions'
import * as buffing from './buffActions'
import { buffName } from './buffs'
import { buffEntry } from './buffState'
import type { Call, CallOf, DropReason } from './calls'
import type { Catalog } from './catalog'
import * as items from './healingItems'
import { setOverride } from './overrideActions'
import * as table from './tableActions'
import { setTarget } from './targets'
import { countAfterPip, tallyOf } from './deathSaves'
import * as scoring from './scoreActions'
import { TURN_STEP_FLAG } from './turn'

export type { Call, DropReason, Step } from './calls'

const BLESS_SPELL_ID = 'spell:bless'

type Runner<K extends Call['type']> = (state: PlayState, catalog: Catalog, call: CallOf<K>, t: number) => actions.ActionResult | null

/**
 * How each kind of call runs. Null when there is nothing to do (the same contract as the actions). A call with a stated payment is
 * strict: if that payment is not available any more the cast does not happen, it is never paid some other way. The toggles check the
 * value they set first, so a replay that finds the work already done does nothing instead of flipping it back.
 */
const RUNNERS: { [K in Call['type']]: Runner<K> } = {
  cast: (state, catalog, call, t) => actions.castSpell(state, catalog, call.spellId, call.requested, t),
  slot: (state, catalog, call, t) => actions.adjustSlot(state, catalog, call.level, call.direction, t),
  newTurn: (state, catalog, call, t) => actions.startNewTurn(state, catalog, t, call.turnSeconds),
  endTimer: (state, catalog, call, t) => actions.endTimer(state, catalog, call.spellId, t),
  turnStep: (state, _catalog, call, t) => (state.turn[TURN_STEP_FLAG[call.step]] === call.on ? null : actions.toggleTurnStep(state, call.step, t)),
  feature: (state, catalog, call, t) => actions.activateFeature(state, catalog, call.featureId, call.amount, t),
  prepared: (state, catalog, call, t) => (state.prepared.includes(call.spellId) === call.on ? null : actions.togglePrepared(state, catalog, call.spellId, t)),
  favorite: (state, catalog, call, t) => (state.favorites.includes(call.spellId) === call.on ? null : actions.toggleFavorite(state, catalog, call.spellId, t)),
  counter: (state, catalog, call, t) => actions.adjustCounter(state, catalog, call.counterId, call.delta, t),
  hp: (state, catalog, call, t) => actions.adjustHp(state, catalog, call.delta, t),
  hpSet: (state, catalog, call, t) => actions.setHp(state, catalog, call.value, t),
  tempHpSet: (state, _catalog, call, t) => actions.setTempHp(state, call.value, t),
  rest: (state, catalog, call, t) => actions.takeRest(state, catalog, call.kind, t, call.hitDice),
  itemAdd: (state, _catalog, call, t) => items.addItem(state, call.item, t),
  itemEdit: (state, _catalog, call, t) => items.editItem(state, call.id, call.spec, t),
  itemRemove: (state, _catalog, call, t) => items.removeItem(state, call.id, t),
  itemCount: (state, _catalog, call, t) => items.adjustItemCount(state, call.id, call.delta, t),
  itemUse: (state, _catalog, call, t) => items.consumeItem(state, call, t),
  initiative: (state, _catalog, call, t) => table.setInitiative(state, call.value, t),
  inspirationHeld: (state, _catalog, call, t) => table.setInspirationHeld(state, call.held, t),
  inspirationDie: (state, _catalog, call, t) => table.setInspirationDie(state, call.die, t),
  heroicInspiration: (state, _catalog, call, t) => table.setHeroicInspiration(state, call.held, t),
  blessHeld: (state, _catalog, call, t) => table.setBlessHeld(state, call.held, t),
  blessDie: (state, _catalog, call, t) => table.setBlessDie(state, call.die, t),
  condition: (state, catalog, call, t) => table.setCondition(state, catalog, call.id, call.on, t),
  conditionSource: (state, _catalog, call, t) => table.setConditionSource(state, call.id, call.source, t),
  override: (state, catalog, call, t) => setOverride(state, catalog, call.stat, call.value, t),
  exhaustion: (state, catalog, call, t) => table.setExhaustion(state, catalog, call.delta, t),
  concentrate: (state, catalog, call, t) => actions.markConcentration(state, catalog, call.spellId, t),
  target: (state, _catalog, call, t) => setTarget(state, call.spellId, call.at, call.target, t),
  deathSave: (state, _catalog, call, t) => table.setDeathSave(state, call.save, call.delta, t),
  rememberedFailures: (state, _catalog, call, t) => table.setRememberedFailures(state, call.delta, t),
  carryDeathFailures: (state, _catalog, call, t) => table.setCarryDeathFailures(state, call.on, t),
  scoreEffect: (state, catalog, call, t) => scoring.addScoreEffect(state, catalog, call.effect, t, call.cancelledByItem),
  scoreOrder: (state, catalog, call, t) => scoring.setScoreOrder(state, catalog, call.ability, call.order, t),
  scoreEffectEnd: (state, catalog, call, t) => scoring.endScoreEffect(state, catalog, call.id, t),
  buffAdd: (state, catalog, call, t) => buffing.addBuff(state, catalog, call.buff, t),
  buffEnd: (state, catalog, call, t) => buffing.endBuff(state, catalog, call.id, t),
  scoreBase: (state, catalog, call, t) => scoring.setScoreBase(state, catalog, call.ability, call.value, t),
  scoreItem: (state, catalog, call, t) => scoring.setScoreItem(state, catalog, call.key, call.on, t),
  dropConcentration: (state, catalog, call, t) => (state.concentration === call.spellId ? actions.dropConcentration(state, catalog, t) : null)
}

export function runCall(state: PlayState, catalog: Catalog, call: Call, t: number): actions.ActionResult | null {
  // The table is keyed by kind, so the runner for `call.type` takes exactly this call; TypeScript cannot see that through the lookup.
  const result = (RUNNERS[call.type] as Runner<Call['type']>)(state, catalog, call, t)
  if (!result) return null
  const noted = remindOfBless(state, result)
  return call.type === 'buffEnd' ? noted : noteEndedBuffs(state, noted, call, t)
}

/** An effect can end as a side effect (a spell dropped, a timer run out): say so, with the numbers it moved. */
function noteEndedBuffs(before: PlayState, result: actions.ActionResult, call: Call, t: number): actions.ActionResult {
  const gone = before.buffs.filter((b) => !result.state.buffs.some((kept) => kept.id === b.id))
  // A rest has already named and logged the ones it expires; the rest of them went with a spell's timer.
  const lost = call.type === 'rest' ? gone.filter((b) => b.spellId !== null) : gone
  if (lost.length === 0) return result
  const moved = buffing.vitalsChangeText(before.vitals, result.state.vitals)
  const note = `${lost.map(buffName).join(', ')} ended${moved ? ` (${moved})` : ''}`
  const state = lost.reduce((s, b) => actions.appendLog(s, buffEntry(b, false, t)), result.state)
  return { ...result, state, notes: [...(result.notes ?? []), note] }
}

/**
 * The die is marked by hand, so it cannot tell whose Bless it is. When the character's own concentration on Bless ends (by any route) while
 * the die is lit, say so rather than guess. Here because every action passes through, whatever ended it.
 */
function remindOfBless(before: PlayState, result: actions.ActionResult): actions.ActionResult {
  const lost = before.concentration === BLESS_SPELL_ID && result.state.concentration !== BLESS_SPELL_ID
  if (!lost || !result.state.bless.held) return result
  return { ...result, notes: [...(result.notes ?? []), 'Your Bless has ended: end your Bless die if it was that one'] }
}

/**
 * When a call finds nothing to do on a replay, is that a loss? Said for every kind (the compiler insists), so a new action cannot
 * quietly land in the alarming group: idempotent ones are harmless, those that spend something are not.
 */
const DROP_REASON: Record<Call['type'], DropReason> = {
  cast: 'no-longer-possible',
  slot: 'no-longer-possible',
  newTurn: 'no-longer-needed',
  endTimer: 'no-longer-needed',
  turnStep: 'no-longer-needed',
  feature: 'no-longer-possible',
  prepared: 'no-longer-needed',
  favorite: 'no-longer-needed',
  counter: 'no-longer-possible',
  hp: 'no-longer-possible',
  hpSet: 'no-longer-needed',
  tempHpSet: 'no-longer-needed',
  rest: 'no-longer-possible',
  itemAdd: 'no-longer-possible',
  itemEdit: 'no-longer-needed',
  itemRemove: 'no-longer-needed',
  itemCount: 'no-longer-possible',
  itemUse: 'no-longer-possible',
  initiative: 'no-longer-needed',
  inspirationHeld: 'no-longer-needed',
  inspirationDie: 'no-longer-needed',
  heroicInspiration: 'no-longer-needed',
  blessHeld: 'no-longer-needed',
  blessDie: 'no-longer-needed',
  condition: 'no-longer-needed',
  conditionSource: 'no-longer-needed',
  override: 'no-longer-needed',
  exhaustion: 'no-longer-needed',
  concentrate: 'no-longer-needed',
  target: 'no-longer-needed',
  deathSave: 'no-longer-needed',
  rememberedFailures: 'no-longer-needed',
  carryDeathFailures: 'no-longer-needed',
  scoreEffect: 'no-longer-possible',
  scoreOrder: 'no-longer-needed',
  scoreEffectEnd: 'no-longer-needed',
  buffAdd: 'no-longer-possible',
  buffEnd: 'no-longer-needed',
  scoreBase: 'no-longer-needed',
  scoreItem: 'no-longer-needed',
  dropConcentration: 'no-longer-needed'
}

export const dropReason = (call: Call): DropReason => DROP_REASON[call.type]

/**
 * The calls the store makes for the actions whose call depends on the sheet at that moment (a toggle sets the opposite of what it is
 * now), so the store stays a dispatcher and the rule about "which value" lives with the rules.
 */
export const callFor = {
  turnStep: (play: PlayState, step: TurnStep): Call => ({ type: 'turnStep', step, on: !play.turn[TURN_STEP_FLAG[step]] }),
  prepared: (play: PlayState, spellId: string): Call => ({ type: 'prepared', spellId, on: !play.prepared.includes(spellId) }),
  favorite: (play: PlayState, spellId: string): Call => ({ type: 'favorite', spellId, on: !play.favorites.includes(spellId) }),
  condition: (play: PlayState, id: ConditionId): Call => ({ type: 'condition', id, on: !play.conditions.includes(id) }),
  /** A tap on pip `pip` (1 to 3) of one row: marks up to it, or takes the last marked one back. */
  deathSave: (play: PlayState, save: DeathSaveKind, pip: number): Call => ({ type: 'deathSave', save, delta: countAfterPip(play.deathSaves, save, pip) - tallyOf(play.deathSaves, save) }),
  /** The same tap on the failures remembered from the last fall, above 0 hit points. */
  rememberedFailures: (play: PlayState, pip: number): Call => ({
    type: 'rememberedFailures',
    delta: countAfterPip({ successes: 0, failures: play.rememberedFailures }, 'failure', pip) - play.rememberedFailures
  }),
  dropConcentration: (play: PlayState): Call | null => (play.concentration ? { type: 'dropConcentration', spellId: play.concentration } : null),
  /**
   * A cast runs with the payment the card showed (strict, so a refused cast looks like one). Only a payment the player picked is
   * remembered for a replay; a default cast is remembered as "pay the way the card would".
   */
  cast: (spellId: string, payment: Payment | undefined, picked: boolean): { live: Call; replayAs: Call } => {
    const live: Call = { type: 'cast', spellId, ...(payment ? { requested: payment } : {}) }
    return { live, replayAs: picked ? live : { type: 'cast', spellId } }
  }
}
