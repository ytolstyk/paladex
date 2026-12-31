import { emptyDeathSaves, emptyTurn, LOG_CAP, OTHER_CONCENTRATION, type TurnStep } from '@shared/constants'
import type { LogEntry, PlayState } from '@shared/schema'
import type { Payment, Spell } from '@shared/types'
import type { Catalog } from './catalog'
import { availableCosts, featureSpendCap, samePayment } from './cost'
import { carriedFailures, damageOutcome, deathStatus, failuresText, isClearSaves, settleDeathSaves, toRemember } from './deathSaves'
import { sameValue } from './equal'
import { abilityMod, concentrationDc, signed } from './derived'
import { scoredCharacter } from './scores'
import { buffName } from './buffs'
import { buffEntry, expireBuffs, releaseOnRecast } from './buffState'
import { modifiersOf } from './modifiers'
import { saveModifier } from './stats'
import { expireScoreEffects, settleVitals } from './scoreState'
import { effectEntry, effectText } from './scoreText'
import { usedAfterRest, type RestKind } from './rests'
import { HIT_DICE_COUNTER, hitDiceHealing, hitDiceLeft, usableDice } from './hitDice'
import { isChoosable } from './prepared'
import { clamp, slotKey, slotsRemaining, slotsUsedAt } from './slots'
import { elapse, endedText, REST_SECONDS, settleTimers, startTimer } from './timers'
import { applyToTurn, isTurnClear, turnActionOf, turnWarnings, TURN_STEP_FLAG, withStep, type TurnWarning } from './turn'
import { COALESCE_MS, undoKey, type UndoMeta } from './undo'

/**
 * Every game mutation is a pure function `(state, catalog, args, now) => ActionResult | null`.
 * `null` means "nothing to do" (e.g. no slot left, already at zero) so callers never record empty history.
 * The store only dispatches these (as `Call`s, see `steps.ts`); it contains no rules.
 */
export interface ActionResult {
  state: PlayState
  undo: UndoMeta
  entry: LogEntry
  /** Message for the toast. Casts default to their log line when this is absent. */
  toast?: string
  /** Reminders said after the message, whatever it is (they never replace it). */
  notes?: string[]
  /** Turn-economy rules this action goes against. Soft: the action still happens and the table's ruling wins. */
  warnings?: TurnWarning[]
}

export function appendLog(state: PlayState, entry: LogEntry): PlayState {
  return { ...state, log: [...state.log, entry].slice(-LOG_CAP) }
}

/**
 * Like `appendLog`, but a run of the same kind of manual edit (stepping a dial) becomes one entry: when the newest entry has
 * the same kind and is within the undo coalescing window, it is replaced. Otherwise a few seconds on the dial would push
 * real casts and rests out of the capped log, and the footer would show "Initiative set to 3" over the last real action.
 */
export function appendCoalescedLog(state: PlayState, entry: LogEntry): PlayState {
  const last = state.log.at(-1)
  if (last?.kind !== entry.kind || entry.t - last.t > COALESCE_MS) return appendLog(state, entry)
  return { ...state, log: [...state.log.slice(0, -1), entry] }
}

/**
 * Like `appendCoalescedLog`, but for one turn step. A toggle always flips the step, so a second tap on the same step within the undo
 * window only undoes the first (a mis-tap and its correction): both entries go. Another step's entry is never touched.
 */
function appendTurnStepLog(state: PlayState, entry: LogEntry): PlayState {
  const last = state.log.at(-1)
  const isCorrection = last?.kind === 'turn-step' && last.step === entry.step && entry.t - last.t <= COALESCE_MS
  return isCorrection ? { ...state, log: state.log.slice(0, -1) } : appendLog(state, entry)
}

function pay(state: PlayState, payment: Payment): PlayState {
  switch (payment.kind) {
    case 'slot':
      return {
        ...state,
        slotsUsed: { ...state.slotsUsed, [slotKey(payment.level)]: slotsUsedAt(state.slotsUsed, payment.level) + 1 }
      }
    case 'free':
    case 'charge':
      return {
        ...state,
        counters: { ...state.counters, [payment.counterId]: (state.counters[payment.counterId] ?? 0) + 1 }
      }
    case 'none':
      return state
  }
}

/** Starting concentration on `spell` ends any other concentration spell; reports which one ended. */
function swapConcentration(state: PlayState, spell: Spell): { state: PlayState; ended: string | null } {
  if (!spell.concentration) return { state, ended: null }
  const ended = state.concentration && state.concentration !== spell.id ? state.concentration : null
  return { state: { ...state, concentration: spell.id }, ended }
}

/**
 * Cast a spell. `requested` picks a specific payment (e.g. an upcast level); without it the spell's own
 * preference order wins (free casts before slots). A payment that isn't currently available is refused (this is the strict
 * check; `paymentOptions` in `cost.ts` is the lenient one that falls back, for what a card shows).
 */
export function castSpell(
  state: PlayState,
  catalog: Catalog,
  spellId: string,
  requested: Payment | undefined,
  now: number
): ActionResult | null {
  const spell = catalog.spellById(spellId)
  if (!spell) return null
  const choices = availableCosts(state, spell, catalog)
  const payment = requested ? choices.find((c) => samePayment(c, requested)) : choices[0]
  if (!payment) return null

  const concentration = swapConcentration(pay(state, payment), spell)
  const released = releaseOnRecast(concentration.state.buffs, spell.id, spell.concentration)
  const withTimer = settleTimers(startTimer({ ...concentration.state, buffs: released }, spell, now), catalog)
  const entry: LogEntry = {
    t: now,
    kind: 'cast',
    spellId: spell.id,
    via: payment.kind,
    ...(payment.kind === 'slot' ? { level: payment.level } : {}),
    ...(concentration.ended ? { endedSpellId: concentration.ended } : {})
  }
  const action = turnActionOf(spell, payment.kind === 'slot')
  const warnings = turnWarnings(state.turn, action)
  return {
    state: appendLog({ ...withTimer, turn: applyToTurn(state.turn, { ...action, isSpellCast: true }) }, entry),
    undo: { kind: 'cast' },
    entry,
    ...(warnings.length > 0 ? { warnings } : {})
  }
}

/** Manual gem correction. Spending needs a slot left; restoring needs one spent. */
export function adjustSlot(
  state: PlayState,
  catalog: Catalog,
  level: number,
  direction: 'spend' | 'restore',
  now: number
): ActionResult | null {
  const capacity = catalog.slotCapacity[level - 1]
  if (capacity === undefined) return null
  const used = slotsUsedAt(state.slotsUsed, level)

  let nextUsed: number
  if (direction === 'spend') {
    if (slotsRemaining(catalog.slotCapacity, state.slotsUsed, level) <= 0) return null
    nextUsed = used + 1
  } else {
    if (used <= 0) return null
    nextUsed = clamp(used - 1, 0, capacity)
  }

  const entry: LogEntry = { t: now, kind: direction === 'spend' ? 'slot-spend' : 'slot-restore', level }
  return {
    state: appendLog({ ...state, slotsUsed: { ...state.slotsUsed, [slotKey(level)]: nextUsed } }, entry),
    undo: { kind: 'edit', key: undoKey.slot(level) },
    entry
  }
}

/** One `timer-end` log entry for each spell whose timer ran out, so an expiry missed in the toast is still in the log (the footer shows it). */
function appendEnded(state: PlayState, ended: readonly string[], now: number): PlayState {
  if (ended.length === 0) return state
  const entries = ended.map((spellId): LogEntry => ({ t: now, kind: 'timer-end', spellId }))
  return { ...state, log: [...state.log, ...entries].slice(-LOG_CAP) }
}

/**
 * Start a new turn: clears the turn and takes `turnSeconds` off every running spell timer, ending the ones that run out. It is a
 * no-op (no history, write or lost undo step) only when the turn is clear and nothing is counting down. When it only ticks timers
 * (the turn was already clear) a run of presses is one undo step and one log line, like a run of dial taps.
 */
export function startNewTurn(state: PlayState, catalog: Catalog, now: number, turnSeconds: number): ActionResult | null {
  const turnWasClear = isTurnClear(state.turn)
  if (turnWasClear && state.timers.length === 0) return null
  const { state: ticked, ended } = elapse({ ...state, turn: emptyTurn() }, catalog, turnSeconds)
  const entry: LogEntry = { t: now, kind: 'new-turn' }
  const logged = turnWasClear ? appendCoalescedLog(ticked, entry) : appendLog(ticked, entry)
  return {
    state: appendEnded(logged, ended, now),
    undo: turnWasClear ? { kind: 'edit', key: undoKey.newTurn } : { kind: 'turn' },
    entry,
    ...(ended.length > 0 ? { toast: endedText(ended.map((id) => catalog.nameOf(id))) } : {})
  }
}

/** The player ends a running timer (the effect was dispelled, or the table's ruling differs). Ending a concentration spell ends the concentration. */
export function endTimer(state: PlayState, catalog: Catalog, spellId: string, now: number): ActionResult | null {
  if (!state.timers.some((t) => t.spellId === spellId)) return null
  const entry: LogEntry = { t: now, kind: 'timer-end', spellId }
  const next = settleTimers(
    {
      ...state,
      timers: state.timers.filter((t) => t.spellId !== spellId),
      concentration: state.concentration === spellId ? null : state.concentration
    },
    catalog
  )
  return { state: appendLog(next, entry), undo: { kind: 'toggle' }, entry, toast: `${catalog.nameOf(spellId)} timer ended` }
}

/**
 * Mark a turn step used, or clear it again. Always changes something, so it never returns null. A run of taps on one step is one
 * undo step (a mis-tap and its correction should not push real casts out of the undo history).
 */
export function toggleTurnStep(state: PlayState, step: TurnStep, now: number): ActionResult {
  const on = !state.turn[TURN_STEP_FLAG[step]]
  const entry: LogEntry = { t: now, kind: 'turn-step', step, on }
  return { state: appendTurnStepLog({ ...state, turn: withStep(state.turn, step, on) }, entry), undo: { kind: 'edit', key: undoKey.turnStep(step) }, entry }
}

/** Choose or un-choose a spell for today. Cantrips and always-prepared spells have nothing to toggle. */
export function togglePrepared(state: PlayState, catalog: Catalog, spellId: string, now: number): ActionResult | null {
  const spell = catalog.spellById(spellId)
  if (!spell || !isChoosable(spell)) return null
  const isChosen = state.prepared.includes(spellId)
  const prepared = isChosen ? state.prepared.filter((id) => id !== spellId) : [...state.prepared, spellId]
  const entry: LogEntry = { t: now, kind: isChosen ? 'unprepare' : 'prepare', spellId }
  return { state: appendLog({ ...state, prepared }, entry), undo: { kind: 'toggle' }, entry }
}

/** Star or unstar a spell. Any spell in the catalog can be a favorite, prepared or not. */
export function toggleFavorite(state: PlayState, catalog: Catalog, spellId: string, now: number): ActionResult | null {
  if (!catalog.spellById(spellId)) return null
  const isStarred = state.favorites.includes(spellId)
  const favorites = isStarred ? state.favorites.filter((id) => id !== spellId) : [...state.favorites, spellId]
  const entry: LogEntry = { t: now, kind: isStarred ? 'unfavorite' : 'favorite', spellId }
  return { state: appendLog({ ...state, favorites }, entry), undo: { kind: 'toggle' }, entry }
}

/**
 * Say by hand what is being concentrated on, when it was not cast from a card (an item charge spent in the resources panel, a spell
 * cast at the table). Nothing is paid and the turn is untouched; a spell's timer starts as a cast would. Any other concentration ends.
 */
export function markConcentration(state: PlayState, catalog: Catalog, spellId: string, now: number): ActionResult | null {
  const spell = catalog.spellById(spellId)
  if (spellId !== OTHER_CONCENTRATION && !spell?.concentration) return null
  if (state.concentration === spellId) return null
  const ended = state.concentration
  const held = { ...state, concentration: spellId }
  const next = settleTimers(spell ? startTimer(held, spell, now) : held, catalog)
  const entry: LogEntry = { t: now, kind: 'concentrate', spellId, ...(ended ? { endedSpellId: ended } : {}) }
  return {
    state: appendLog(next, entry),
    undo: { kind: 'toggle' },
    entry,
    ...(ended ? { toast: `Concentration on ${catalog.nameOf(ended)} ends` } : {})
  }
}

export function dropConcentration(state: PlayState, catalog: Catalog, now: number): ActionResult | null {
  if (!state.concentration) return null
  const entry: LogEntry = { t: now, kind: 'drop-concentration', spellId: state.concentration }
  return { state: appendLog(settleTimers({ ...state, concentration: null }, catalog), entry), undo: { kind: 'toggle' }, entry }
}

/**
 * Spend (negative `delta`) or restore (positive) part of a resource, never below 0 or above its maximum.
 * Note the inversion: `delta` and the logged `amount` are in the "remaining" direction, while `counters` stores what
 * has been *used*, hence `used - delta`. The logged amount is what actually changed, not what was asked for.
 */
export function adjustCounter(state: PlayState, catalog: Catalog, counterId: string, delta: number, now: number): ActionResult | null {
  const def = catalog.counterById(counterId)
  if (!def || !Number.isSafeInteger(delta) || delta === 0) return null
  const used = state.counters[counterId] ?? 0
  const nextUsed = clamp(used - delta, 0, def.max)
  if (nextUsed === used) return null
  const entry: LogEntry = { t: now, kind: 'counter', counterId, amount: used - nextUsed }
  return {
    state: appendLog({ ...state, counters: { ...state.counters, [counterId]: nextUsed } }, entry),
    undo: { kind: 'edit', key: undoKey.counter(counterId) },
    entry
  }
}

/** Far beyond any real grant, and safe to save. */
export const TEMP_HP_MAX = 999

/** What one hit point change did, before it is written to the sheet. */
interface HpChange {
  vitals: PlayState['vitals']
  concentration: string | null
  deathSaves: PlayState['deathSaves']
  rememberedFailures: number
  /** Sentences for the toast, in order. */
  notes: string[]
  /** The log amount: healing is what was restored, damage is the blow as entered. */
  logged: number
}

/** What the table hears when a character gets back up. Null when there is nothing to say. */
function gettingUpNote(state: PlayState): string | null {
  const { rememberedFailures: failures, carryDeathFailures: carry } = state
  if (failures === 0) return isClearSaves(state.deathSaves) ? null : 'Back above 0 hit points: death saves cleared'
  const fate = carry ? 'will carry over' : 'noted, not carried over unless you tick the box'
  return `Back above 0 hit points: ${failuresText(failures)} ${fate}`
}

/** What the table hears when a character goes down, with whatever they bring from the last fall. */
function goingDownNote(endsConcentration: boolean, carried: number): string {
  const begin = endsConcentration ? 'Death saves begin' : 'Down to 0 hit points: death saves begin'
  return carried > 0 ? `${begin}, ${failuresText(carried)} carried over` : begin
}

/** Healing, capped at the maximum. Any hit point above 0 clears the death saves. Null at full health. */
export function healHp(state: PlayState, heal: number): HpChange | null {
  const { hp, hpMax } = state.vitals
  const healed = Math.min(hpMax, hp + heal)
  if (healed === hp) return null
  const note = hp === 0 ? gettingUpNote(state) : null
  return {
    vitals: { ...state.vitals, hp: healed },
    concentration: state.concentration,
    deathSaves: state.deathSaves, // `settleDeathSaves` clears it, now there are hit points
    rememberedFailures: state.rememberedFailures,
    notes: note ? [note] : [],
    logged: healed - hp
  }
}

/**
 * Damage: temporary hit points soak it first, concentration is tested (or ends at 0) and the death saves move (`damageOutcome`). Null when
 * nothing changes: none of it reached a hit point or a temporary one, and the tally has nothing to take (a dead character).
 */
function damageHp(state: PlayState, catalog: Catalog, damage: number): HpChange | null {
  const { hp, hpMax, tempHp } = state.vitals
  const absorbed = Math.min(tempHp, damage)
  const damageToHp = damage - absorbed
  const hpAfter = Math.max(0, hp - damageToHp)
  const carried = carriedFailures(state)
  const outcome = damageOutcome(hp, hpMax, damageToHp, state.deathSaves, carried)
  if (hpAfter === hp && absorbed === 0 && sameValue(outcome.saves, state.deathSaves)) return null

  const notes: string[] = []
  const endsConcentration = state.concentration !== null && hpAfter === 0
  if (state.concentration) {
    const name = catalog.nameOf(state.concentration)
    if (endsConcentration) {
      notes.push(`Down to 0 hit points: concentration on ${name} ends`)
    } else {
      const character = scoredCharacter(catalog.character, state.scoreChanges)
      const con = signed(saveModifier(character, 'con', modifiersOf(character, state)))
      const bless = state.bless.held ? ` + Bless d${state.bless.die}` : ''
      notes.push(`Concentrating on ${name}: Constitution save, DC ${concentrationDc(damage)} (${con}${bless})`)
    }
  }
  if (outcome.kind === 'down') notes.push(goingDownNote(endsConcentration, carried))
  if (outcome.note) notes.push(outcome.note)

  return {
    vitals: { ...state.vitals, hp: hpAfter, tempHp: tempHp - absorbed },
    concentration: endsConcentration ? null : state.concentration,
    deathSaves: outcome.saves,
    // A blow that marked (or killed) is remembered; starting a tally is not, so a fall with the switch off forgets nothing.
    rememberedFailures: outcome.kind === 'failure' || outcome.kind === 'dead' ? toRemember(outcome.saves.failures) : state.rememberedFailures,
    notes,
    logged: -damage
  }
}

/** The one end of every hit point writer: settle the death saves and timers, log the change, make it one (coalescing) undo step. */
function commitHpChange(state: PlayState, catalog: Catalog, change: HpChange, now: number): ActionResult {
  const { vitals, concentration, deathSaves, rememberedFailures, notes, logged } = change
  const entry: LogEntry = { t: now, kind: 'hp', amount: logged }
  return {
    state: appendLog(settleTimers(settleDeathSaves({ ...state, vitals, concentration, deathSaves, rememberedFailures }), catalog), entry),
    undo: { kind: 'edit', key: undoKey.hp },
    entry,
    ...(notes.length > 0 ? { toast: notes.join('. ') } : {})
  }
}

/** Hit points down to `target` (below the current number) without a blow: temporary hit points stay, the only notes are about reaching 0. */
function lowerHp(state: PlayState, catalog: Catalog, target: number): HpChange {
  const endsConcentration = state.concentration !== null && target === 0
  const notes: string[] = []
  if (endsConcentration && state.concentration) notes.push(`Down to 0 hit points: concentration on ${catalog.nameOf(state.concentration)} ends`)
  const carried = carriedFailures(state)
  if (target === 0) notes.push(goingDownNote(endsConcentration, carried))
  return {
    vitals: { ...state.vitals, hp: target },
    concentration: endsConcentration ? null : state.concentration,
    deathSaves: target === 0 ? { successes: 0, failures: carried } : state.deathSaves,
    rememberedFailures: state.rememberedFailures,
    notes,
    logged: target - state.vitals.hp
  }
}

/**
 * Damage (negative `delta`) or healing (positive). Taking damage while concentrating reports the Constitution save DC; dropping to
 * 0 hit points ends concentration and starts death saves. Death saves move by themselves where the rules leave no choice (damage at 0 is a
 * failure, massive damage is death) and clear when hit points come back; marking the rolls is the player's (`setDeathSave`).
 * Logged `amount`: healing is what was actually restored (capped at the maximum); damage is the amount taken as entered, since the save
 * DC and "took N damage" are about the blow, not the hit points that were left to lose. Null when nothing changes.
 */
export function adjustHp(state: PlayState, catalog: Catalog, delta: number, now: number): ActionResult | null {
  if (!Number.isSafeInteger(delta) || delta === 0) return null
  const change = delta > 0 ? healHp(state, delta) : damageHp(state, catalog, -delta)
  return change && commitHpChange(state, catalog, change, now)
}

/**
 * Set hit points to exactly `value` (held to 0 and the maximum): a correction, not a blow. Going up is healing. Going down does not touch
 * temporary hit points and asks for no concentration save; it only does what reaching the number does (0 ends concentration and starts the
 * death saves). Logged as the change, like any other hit point step. Null when it is already that number.
 */
export function setHp(state: PlayState, catalog: Catalog, value: number, now: number): ActionResult | null {
  if (!Number.isSafeInteger(value)) return null
  const { hp, hpMax } = state.vitals
  const target = clamp(value, 0, hpMax)
  if (target === hp) return null
  const change = target > hp ? healHp(state, target - hp) : lowerHp(state, catalog, target)
  return change && commitHpChange(state, catalog, change, now)
}

/**
 * Temporary hit points to exactly `value`. They replace whatever is there, never add to it (2024 rules: you keep one pool or the other),
 * and 0 ends them. Damage spends them first (`damageHp`); a long rest clears them. Null when nothing changes.
 */
export function setTempHp(state: PlayState, value: number, now: number): ActionResult | null {
  if (!Number.isSafeInteger(value)) return null
  const tempHp = clamp(value, 0, TEMP_HP_MAX)
  if (tempHp === state.vitals.tempHp) return null
  const entry: LogEntry = { t: now, kind: 'temp-hp', amount: tempHp }
  return {
    state: appendLog({ ...state, vitals: { ...state.vitals, tempHp } }, entry),
    undo: { kind: 'edit', key: undoKey.tempHp },
    entry
  }
}

/**
 * The Hit Dice of a short rest, healed once the rest is over (so the Constitution modifier and the maximum are the settled ones). Rolls
 * there are no dice for are ignored and said so, never a refusal: a history replay must not drop the whole rest over them.
 */
function spendHitDice(
  before: PlayState,
  rested: PlayState,
  catalog: Catalog,
  rolled: readonly number[]
): { state: PlayState; notes: string[]; regained: number | undefined } {
  if (rolled.length === 0) return { state: rested, notes: [], regained: undefined }
  const dead = deathStatus(before.vitals.hp, before.deathSaves) === 'dead'
  const faces = dead ? [] : usableDice(rolled, hitDiceLeft(rested.counters, catalog))
  const ignored = rolled.length - faces.length
  const notes = ignored > 0 ? [`${ignored} Hit Die ${ignored === 1 ? 'roll' : 'rolls'} not used`] : []
  if (faces.length === 0) return { state: rested, notes, regained: undefined }
  const con = abilityMod(scoredCharacter(catalog.character, rested.scoreChanges).abilities.con)
  const change = healHp(rested, hitDiceHealing(faces, con))
  const state: PlayState = {
    ...rested,
    vitals: change?.vitals ?? rested.vitals,
    counters: { ...rested.counters, [HIT_DICE_COUNTER]: (rested.counters[HIT_DICE_COUNTER] ?? 0) + faces.length }
  }
  const regained = change?.logged ?? 0
  notes.unshift(`${faces.length} Hit ${faces.length === 1 ? 'Die' : 'Dice'} spent: healed ${regained}`)
  return { state: settleDeathSaves(state), notes: [...notes, ...(change?.notes ?? [])], regained }
}

/**
 * Short rest: only counters whose policy says so come back. Long rest: also slots, hit points, death saves (remembered failures too), concentration and the turn,
 * and one level of exhaustion goes. Either rest is at least an hour, which outlasts Bardic Inspiration and Bless, so neither is left after one.
 */
export function takeRest(state: PlayState, catalog: Catalog, rest: RestKind, now: number, hitDice: readonly number[] = []): ActionResult {
  const counters = usedAfterRest(state.counters, catalog, rest)
  const restToast = rest === 'long' ? 'Long rest: slots, resources and hit points restored' : 'Short rest taken'
  const { changes: scoreChanges, expired, lasting } = expireScoreEffects(state.scoreChanges, rest)
  // Scores are settled first, so a long rest that ends a Constitution curse heals to the restored maximum.
  const { buffs, expired: endedBuffs } = expireBuffs(state.buffs, rest)
  const settled = settleVitals({ ...state, counters, scoreChanges, buffs, inspiration: { ...state.inspiration, held: false }, bless: { ...state.bless, held: false } }, catalog.character)
  const rested: PlayState =
    rest === 'long'
      ? {
          ...settled,
          slotsUsed: {},
          concentration: null,
          exhaustion: Math.max(0, settled.exhaustion - 1),
          turn: emptyTurn(),
          rememberedFailures: 0,
          vitals: { ...settled.vitals, hp: settled.vitals.hpMax, tempHp: 0 }
        }
      : settled
  // The rest also lets time pass for the spell timers: a timer it runs out is over, and one on a spell whose concentration the rest ended goes with it.
  const { state: next, ended } = elapse(settleDeathSaves(rested), catalog, REST_SECONDS[rest])
  const healed = rest === 'short' ? spendHitDice(state, next, catalog, hitDice) : { state: next, notes: [], regained: undefined }
  const entry: LogEntry = { t: now, kind: rest === 'long' ? 'long-rest' : 'short-rest', ...(healed.regained !== undefined ? { amount: healed.regained } : {}) }
  // A long rest is when a player expects to be rid of a curse, so name what it did not lift (a forced score is one too).
  const stillOn = rest === 'long' ? lasting.filter((e) => e.kind === 'reduce' || e.kind === 'exact') : []
  // A curse that only an effect records (a penalty with a cause and no rest to end it) is named too.
  const stillCursed = rest === 'long' ? buffs.filter((b) => b.spellId === null && b.mods.some((m) => m.value < 0)) : []
  const still = [...stillOn.map(effectText), ...stillCursed.map(buffName)]
  const notes = [
    restToast,
    ...healed.notes,
    state.inspiration.held ? 'Bardic Inspiration has run out' : '',
    state.bless.held ? 'Bless has ended' : '',
    rest === 'long' && state.exhaustion > 0 ? `Exhaustion down to ${rested.exhaustion}` : '',
    rest === 'long' && state.rememberedFailures > 0 ? 'Death save failures cleared' : '',
    endedText([...expired.map(effectText), ...endedBuffs.map(buffName), ...ended.map((id) => catalog.nameOf(id))]),
    still.length > 0 ? `Still on you: ${still.join(', ')}` : ''
  ]
  const afterScores = expired.reduce((s, effect) => appendLog(s, effectEntry(effect, false, now)), appendLog(healed.state, entry))
  const logged = endedBuffs.reduce((s, buff) => appendLog(s, buffEntry(buff, false, now)), afterScores)
  return {
    state: appendEnded(logged, ended, now),
    undo: { kind: 'rest' },
    entry,
    toast: notes.filter(Boolean).join('. ')
  }
}

/**
 * Use a class/race feature: spend from its counter (one use, or a chosen amount from a pool) and, if it takes a bonus
 * action, mark the turn's bonus action. A pool amount is clamped to what is left and to the feature's per-use limit.
 * Returns null when there is nothing left to spend.
 */
export function activateFeature(state: PlayState, catalog: Catalog, featureId: string, amount: number, now: number): ActionResult | null {
  const feature = catalog.featureById(featureId)
  const counter = feature && catalog.counterById(feature.counterId)
  if (!feature || !counter) return null

  const cap = featureSpendCap(feature, counter, state.counters)
  const isPool = feature.spend.kind === 'pool'
  if (cap < 1 || (isPool && !Number.isFinite(amount))) return null
  const spent = isPool ? clamp(Math.floor(amount), 1, cap) : 1

  const entry: LogEntry = { t: now, kind: 'feature', featureId, amount: spent }
  const action = turnActionOf(feature, false)
  const warnings = turnWarnings(state.turn, action)
  const next: PlayState = {
    ...state,
    counters: { ...state.counters, [counter.id]: (state.counters[counter.id] ?? 0) + spent },
    turn: applyToTurn(state.turn, { ...action, isSpellCast: false })
  }
  return { state: appendLog(next, entry), undo: { kind: 'cast' }, entry, ...(warnings.length > 0 ? { warnings } : {}) }
}
