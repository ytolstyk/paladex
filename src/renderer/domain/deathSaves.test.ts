import { describe, expect, it } from 'vitest'
import { emptyDeathSaves } from '@shared/constants'
import { adjustHp, setHp, takeRest } from './actions'
import { replay, stepsOf } from './replay'
import { DEATH_SAVE_LIMIT } from '@shared/constants'
import { PIP_NUMERALS, afterMark, countAfterPip, damageOutcome, deathStatus, endingToast, settleDeathSaves } from './deathSaves'
import { formatLog } from './log'
import { callFor, runCall } from './steps'
import { setCarryDeathFailures, setDeathSave, setRememberedFailures } from './tableActions'
import { bless, freshState, runSession, testCatalog } from './testing'

const catalog = testCatalog()
const fresh = freshState(catalog)
const atZero = { ...fresh, vitals: { ...fresh.vitals, hp: 0 } }
const saves = (successes: number, failures: number) => ({ successes, failures })
const withSaves = (successes: number, failures: number) => ({ ...atZero, deathSaves: saves(successes, failures) })

describe('deathStatus', () => {
  it('is only a thing at 0 hit points', () => {
    expect(deathStatus(1, saves(0, 0))).toBe('up')
    expect(deathStatus(0, saves(0, 0))).toBe('dying')
    expect(deathStatus(0, saves(2, 2))).toBe('dying')
  })

  it('is stable on three successes and dead on three failures, and failures win a tie', () => {
    expect(deathStatus(0, saves(3, 0))).toBe('stable')
    expect(deathStatus(0, saves(0, 3))).toBe('dead')
    expect(deathStatus(0, saves(3, 3))).toBe('dead')
  })
})

describe('countAfterPip', () => {
  it('marks up to a pip past the count, and takes a marked pip back to the one before', () => {
    expect(countAfterPip(saves(0, 0), 'success', 1)).toBe(1)
    expect(countAfterPip(saves(0, 0), 'success', 3)).toBe(3)
    expect(countAfterPip(saves(2, 0), 'success', 2)).toBe(1)
    expect(countAfterPip(saves(2, 0), 'success', 1)).toBe(0)
    expect(countAfterPip(saves(0, 1), 'failure', 1)).toBe(0)
    expect(countAfterPip(saves(3, 1), 'failure', 2)).toBe(2) // the other row is not read
  })
})

describe('damageOutcome', () => {
  it('does nothing for damage that temporary hit points took, or that leaves hit points', () => {
    expect(damageOutcome(10, 52, 0, saves(0, 0), 0)).toMatchObject({ note: null, kind: 'none' })
    expect(damageOutcome(10, 52, 9, saves(0, 0), 0)).toMatchObject({ note: null, kind: 'none' })
    expect(damageOutcome(0, 52, 0, saves(1, 1), 0).saves).toEqual(saves(1, 1))
  })

  it('starts a fresh tally when a blow takes the character down', () => {
    const outcome = damageOutcome(10, 52, 10, saves(2, 1), 0) // the stale marks of an earlier fall are not carried over
    expect(outcome).toMatchObject({ saves: saves(0, 0), kind: 'down' })
    expect(damageOutcome(10, 52, 61, saves(0, 0), 0)).toMatchObject({ saves: saves(0, 0), kind: 'down' }) // 51 over: one short of dying outright
  })

  it('kills outright when the damage left over after reaching 0 is at least the maximum', () => {
    expect(damageOutcome(10, 52, 62, saves(0, 0), 0)).toMatchObject({ saves: saves(0, 3), note: 'Massive damage: dead outright', kind: 'dead' })
    expect(damageOutcome(0, 52, 52, saves(1, 0), 0).saves).toEqual(saves(0, 3))
    expect(damageOutcome(0, 52, 51, saves(1, 0), 0).saves).toEqual(saves(1, 1)) // one short of it is an ordinary failure
  })

  it('marks one failure for damage at 0, and says a critical hit is two', () => {
    const outcome = damageOutcome(0, 52, 4, saves(1, 0), 0)
    expect(outcome.saves).toEqual(saves(1, 1))
    expect(outcome.note).toContain('critical hit')
  })

  it('makes a stable character start again, with the failure, and never from the failures it had before it was stable', () => {
    expect(damageOutcome(0, 52, 3, saves(3, 0), 0).saves).toEqual(saves(0, 1))
    expect(damageOutcome(0, 52, 3, saves(3, 2), 0).saves).toEqual(saves(0, 1))
  })

  it('kills on the third failure, and leaves the dead alone', () => {
    const third = damageOutcome(0, 52, 3, saves(0, 2), 0)
    expect(third.saves).toEqual(saves(0, 3))
    expect(third.note).toContain('dies')
    expect(damageOutcome(0, 52, 3, saves(0, 3), 0)).toMatchObject({ saves: saves(0, 3), note: null })
  })
})

describe('endingToast', () => {
  it('speaks only when the tally ends it', () => {
    expect(endingToast('dying', 'stable')).toContain('stable')
    expect(endingToast('dying', 'dead')).toContain('dies')
    expect(endingToast('dead', 'dead')).toBeNull()
    expect(endingToast('stable', 'dying')).toBeNull()
  })
})

describe('adjustHp and death saves', () => {
  it('starts death saves when damage takes the character to 0, and says so', () => {
    const hit = adjustHp({ ...fresh, vitals: { ...fresh.vitals, hp: 5 } }, catalog, -9, 1)!
    expect(hit.state.vitals.hp).toBe(0)
    expect(hit.state.deathSaves).toEqual(emptyDeathSaves())
    expect(hit.toast).toBe('Down to 0 hit points: death saves begin')
  })

  it('adds the death saves to the concentration line when both happen', () => {
    const concentrating = { ...fresh, concentration: bless.id, vitals: { ...fresh.vitals, hp: 5 } }
    expect(adjustHp(concentrating, catalog, -9, 1)!.toast).toBe('Down to 0 hit points: concentration on Bless ends. Death saves begin')
  })

  it('marks a failure for damage at 0 hit points, which used to change nothing', () => {
    const hit = adjustHp(atZero, catalog, -3, 1)!
    expect(hit.state.deathSaves).toEqual(saves(0, 1))
    expect(hit.state.vitals.hp).toBe(0)
    expect(hit.toast).toContain('1 of 3')
    expect(hit.entry).toMatchObject({ kind: 'hp', amount: -3 })
  })

  it('lets temporary hit points soak damage at 0 without a failure', () => {
    const shielded = { ...atZero, vitals: { ...atZero.vitals, tempHp: 5 } }
    const hit = adjustHp(shielded, catalog, -3, 1)!
    expect(hit.state.deathSaves).toEqual(emptyDeathSaves())
    expect(hit.state.vitals.tempHp).toBe(2)
    expect(adjustHp(shielded, catalog, -8, 1)!.state.deathSaves).toEqual(saves(0, 1)) // 3 got through
  })

  it('kills outright on massive damage, counting temporary hit points as absorbed first', () => {
    const slam = adjustHp({ ...fresh, vitals: { ...fresh.vitals, hp: 10, tempHp: 8 } }, catalog, -70, 1)!
    expect(slam.state.deathSaves).toEqual(saves(0, 3)) // 70 - 8 = 62; 62 - 10 = 52, the maximum
    expect(slam.toast).toBe('Massive damage: dead outright')
    const survived = adjustHp({ ...fresh, vitals: { ...fresh.vitals, hp: 10, tempHp: 8 } }, catalog, -69, 1)!
    expect(survived.state.deathSaves).toEqual(saves(0, 0))
  })

  it('does nothing to a dead character, so there is no step to record', () => {
    expect(adjustHp(withSaves(0, 3), catalog, -5, 1)).toBeNull()
  })

  it('clears the tally when any hit points come back, and says so only when there was one', () => {
    const healed = adjustHp(withSaves(2, 1), catalog, 1, 1)!
    expect(healed.state.vitals.hp).toBe(1)
    expect(healed.state.deathSaves).toEqual(emptyDeathSaves())
    expect(healed.toast).toBe('Back above 0 hit points: death saves cleared')
    expect(adjustHp(atZero, catalog, 4, 1)!.toast).toBeUndefined()
  })

  it('does not touch the tally for ordinary damage and healing above 0', () => {
    const hurt = { ...fresh, vitals: { ...fresh.vitals, hp: 30 } }
    expect(adjustHp(hurt, catalog, -5, 1)!.state.deathSaves).toEqual(emptyDeathSaves())
    expect(adjustHp(hurt, catalog, 5, 1)!.toast).toBeUndefined()
  })
})

describe('takeRest', () => {
  it('a long rest restores the hit points and so clears the tally; a short rest does not', () => {
    expect(takeRest(withSaves(1, 2), catalog, 'long', 1).state.deathSaves).toEqual(emptyDeathSaves())
    expect(takeRest(withSaves(1, 2), catalog, 'short', 1).state.deathSaves).toEqual(saves(1, 2))
  })
})

describe('setDeathSave', () => {
  it('marks a tally, logs it, and is one undo edit per row', () => {
    const marked = setDeathSave(atZero, 'success', 1, 5)!
    expect(marked.state.deathSaves).toEqual(saves(1, 0))
    expect(marked.undo).toEqual({ kind: 'edit', key: 'death-save:success' })
    expect(marked.entry).toEqual({ t: 5, kind: 'death-save', save: 'success', on: true, amount: 1 })
    expect(marked.toast).toBeUndefined()
    expect(setDeathSave(atZero, 'failure', 1, 5)!.undo).toEqual({ kind: 'edit', key: 'death-save:failure' })
  })

  it('words the log, marked or taken back', () => {
    const text = (entry: Parameters<typeof formatLog>[0]) => formatLog(entry, catalog.nameOf)
    const marked = setDeathSave(atZero, 'failure', 2, 1)!
    expect(text(marked.entry)).toBe('Death save failure: 2 of 3')
    expect(text(setDeathSave(marked.state, 'failure', -1, 2)!.entry)).toBe('Death save failure taken back: 1 of 3')
    expect(text({ t: 1, kind: 'death-save' })).toBe('A death save changed') // a hand-edited entry
    expect(text({ t: 1, kind: 'death-save', save: 'success', amount: 99 })).toBe('Death save success') // an amount off the tally is not worded
  })

  it('announces the end of the tally: stable on three successes, dead on three failures', () => {
    expect(setDeathSave(withSaves(2, 0), 'success', 1, 1)!.toast).toContain('stable')
    expect(setDeathSave(withSaves(0, 2), 'failure', 1, 1)!.toast).toContain('dies')
    expect(setDeathSave(withSaves(0, 3), 'success', 1, 1)!.toast).toBeUndefined() // already dead: no second announcement
  })

  it('ends the failures when it makes the character stable', () => {
    expect(setDeathSave(withSaves(2, 2), 'success', 1, 1)!.state.deathSaves).toEqual(saves(3, 0))
    expect(afterMark(saves(3, 2))).toEqual(saves(3, 0))
    expect(afterMark(saves(2, 2))).toEqual(saves(2, 2))
  })

  it('holds the count to the tally, and refuses what changes nothing or cannot be marked', () => {
    expect(setDeathSave(withSaves(2, 0), 'success', 9, 1)!.state.deathSaves.successes).toBe(3)
    expect(setDeathSave(withSaves(1, 0), 'success', -9, 1)!.state.deathSaves.successes).toBe(0)
    expect(setDeathSave(withSaves(3, 0), 'success', 1, 1)).toBeNull() // already at the end
    expect(setDeathSave(atZero, 'success', 0, 1)).toBeNull()
    expect(setDeathSave(fresh, 'success', 1, 1)).toBeNull() // above 0 hit points
    for (const bad of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(setDeathSave(atZero, 'success', bad, 1)).toBeNull()
  })

  it('is a replayable change, and the pip helper builds it from the sheet', () => {
    expect(callFor.deathSave(withSaves(1, 0), 'success', 3)).toEqual({ type: 'deathSave', save: 'success', delta: 2 })
    expect(callFor.deathSave(withSaves(2, 0), 'success', 2)).toEqual({ type: 'deathSave', save: 'success', delta: -1 })
    expect(runCall(withSaves(1, 0), catalog, { type: 'deathSave', save: 'success', delta: 1 }, 1)!.state.deathSaves).toEqual(saves(2, 0))
  })

  it('leaves the later marks counting from what is marked when an earlier step is removed from the history', () => {
    // A tap, then damage that marks a failure by itself, then another tap: removing the first tap must leave 2 failures, not 3.
    const { stack, steps } = runSession(
      catalog,
      [
        { call: { type: 'hp', delta: -52 }, t: 10_000 },
        { call: { type: 'deathSave', save: 'failure', delta: 1 }, t: 20_000 },
        { call: { type: 'hp', delta: -3 }, t: 30_000 },
        { call: { type: 'deathSave', save: 'failure', delta: 0 + 1 }, t: 40_000 }
      ]
    )
    expect(stepsOf(stack)).toHaveLength(4)
    const result = replay(stack, catalog, { kind: 'remove', stepId: steps[1]!.id })
    expect(result?.state.deathSaves).toEqual(saves(0, 2))
  })
})

describe('settleDeathSaves', () => {
  it('clears marks above 0 hit points and leaves everything else the same object', () => {
    const marked = { ...fresh, deathSaves: saves(1, 1) }
    expect(settleDeathSaves(marked).deathSaves).toEqual(saves(0, 0))
    expect(settleDeathSaves(fresh)).toBe(fresh)
    const down = withSaves(1, 1)
    expect(settleDeathSaves(down)).toBe(down)
  })
})

describe('PIP_NUMERALS', () => {
  it('has one numeral for every seal in a row, all different', () => {
    expect(PIP_NUMERALS).toHaveLength(DEATH_SAVE_LIMIT)
    expect(new Set(PIP_NUMERALS).size).toBe(DEATH_SAVE_LIMIT)
  })
})

describe('failures carried over to the next fall', () => {
  const up = (rememberedFailures: number, carry: boolean) => ({ ...fresh, rememberedFailures, carryDeathFailures: carry })
  const down = (successes: number, failures: number, carry: boolean) => ({ ...withSaves(successes, failures), rememberedFailures: failures, carryDeathFailures: carry })
  const falls = [(s: typeof fresh) => adjustHp(s, catalog, -52, 1)!, (s: typeof fresh) => setHp(s, catalog, 0, 1)!]

  it('remembers a failure however it is marked, and forgets it when it is taken back', () => {
    expect(setDeathSave(atZero, 'failure', 2, 1)!.state.rememberedFailures).toBe(2)
    expect(setDeathSave(down(0, 1, false), 'failure', -1, 1)!.state.rememberedFailures).toBe(0)
    expect(adjustHp(atZero, catalog, -3, 1)!.state.rememberedFailures).toBe(1)
    expect(setDeathSave({ ...atZero, rememberedFailures: 2 }, 'success', 1, 1)!.state.rememberedFailures).toBe(2)
  })

  it('clears the tally on getting up, keeps the memory and says what will happen to it', () => {
    for (const carry of [false, true]) {
      const healed = adjustHp(down(2, 1, carry), catalog, 1, 1)!
      expect(healed.state.deathSaves).toEqual(saves(0, 0))
      expect(healed.state.rememberedFailures).toBe(1)
      expect(healed.toast).toContain(carry ? '1 death save failure will carry over' : 'not carried over unless you tick the box')
    }
    expect(adjustHp({ ...up(2, true), vitals: { ...fresh.vitals, hp: 30 } }, catalog, 5, 1)!.toast).toBeUndefined() // said once, on getting up
  })

  it('starts the next fall with them only when the switch is on, by damage and by setting hit points to 0', () => {
    for (const fall of falls) {
      const carried = fall(up(2, true))
      expect(carried.state.deathSaves).toEqual(saves(0, 2))
      expect(carried.toast).toContain('2 death save failures carried over')
      const clean = fall(up(2, false))
      expect(clean.state.deathSaves).toEqual(saves(0, 0))
      expect(clean.state.rememberedFailures).toBe(2) // a fall with the switch off forgets nothing
      expect(clean.toast).not.toContain('carried over')
    }
  })

  it('starts clean after a death, even with the switch on', () => {
    for (const dead of [setDeathSave(down(0, 2, true), 'failure', 1, 1)!, adjustHp(down(0, 1, true), catalog, -52, 1)!]) {
      expect(dead.state.rememberedFailures).toBe(0)
      expect(adjustHp(dead.state, catalog, 1, 1)!.toast).toBe('Back above 0 hit points: death saves cleared')
    }
  })

  it('is forgotten after a long rest, up or down, and kept through a short one', () => {
    for (const state of [up(2, true), down(0, 2, true)]) {
      const rested = takeRest(state, catalog, 'long', 1)
      expect(rested.state.rememberedFailures).toBe(0)
      expect(rested.state.carryDeathFailures).toBe(true)
      expect(rested.toast).toContain('Death save failures cleared')
    }
    expect(takeRest(up(2, true), catalog, 'short', 1).state.rememberedFailures).toBe(2)
  })

  it('keeps the memory through becoming stable, so ticking the box afterwards loses nothing', () => {
    const stable = setDeathSave(down(2, 1, false), 'success', 1, 1)!.state
    expect(stable.deathSaves).toEqual(saves(3, 0))
    expect(stable.rememberedFailures).toBe(1)
    const ticked = setCarryDeathFailures(stable, true, 2)!.state
    expect(adjustHp(ticked, catalog, -3, 3)!.state.deathSaves).toEqual(saves(0, 2)) // a hit while stable starts from them
    expect(adjustHp(stable, catalog, -3, 3)!.state.deathSaves).toEqual(saves(0, 1))
    expect(damageOutcome(0, 52, 3, saves(3, 0), 2)).toMatchObject({ saves: saves(0, 3), note: 'Three failures: the character dies' })
  })

  it('lets the memory be corrected while up only, never to a full row', () => {
    expect(setRememberedFailures(up(1, false), -1, 1)!.state.rememberedFailures).toBe(0)
    expect(setRememberedFailures(up(1, false), 9, 1)!.state.rememberedFailures).toBe(2)
    expect(setRememberedFailures(up(2, false), 1, 1)).toBeNull()
    expect(setRememberedFailures(down(0, 1, false), 1, 1)).toBeNull()
    expect(callFor.rememberedFailures(up(1, false), 1)).toEqual({ type: 'rememberedFailures', delta: -1 })
  })

  it('cannot move a mark between a roll and a memory when the history is corrected', () => {
    const fall = runSession(catalog, [
      { call: { type: 'hp', delta: -52 }, t: 10_000 },
      { call: { type: 'deathSave', save: 'failure', delta: 1 }, t: 20_000 }
    ])
    expect(replay(fall.stack, catalog, { kind: 'remove', stepId: fall.steps[0]!.id })?.state.rememberedFailures).toBe(0)

    const corrected = runSession(catalog, [
      { call: { type: 'hp', delta: -52 }, t: 10_000 },
      { call: { type: 'hp', delta: 5 }, t: 20_000 },
      { call: { type: 'rememberedFailures', delta: 1 }, t: 30_000 }
    ])
    expect(replay(corrected.stack, catalog, { kind: 'remove', stepId: corrected.steps[1]!.id })?.state.deathSaves).toEqual(saves(0, 0))
  })

  it('follows the switch when the history is corrected', () => {
    const session = runSession(catalog, [
      { call: { type: 'hp', delta: -52 }, t: 10_000 },
      { call: { type: 'deathSave', save: 'failure', delta: 1 }, t: 20_000 },
      { call: { type: 'hp', delta: 5 }, t: 30_000 },
      { call: { type: 'carryDeathFailures', on: true }, t: 40_000 },
      { call: { type: 'hp', delta: -5 }, t: 50_000 }
    ])
    expect(session.play.deathSaves).toEqual(saves(0, 1))
    expect(replay(session.stack, catalog, { kind: 'remove', stepId: session.steps[3]!.id })?.state.deathSaves).toEqual(saves(0, 0))
  })

  it('flips the switch without touching the marks or the memory, and says so in the log', () => {
    const on = setCarryDeathFailures(up(2, false), true, 5)!
    expect(on.state.rememberedFailures).toBe(2)
    expect(on.undo).toEqual({ kind: 'edit', key: 'death-save-carry' })
    expect(formatLog(on.entry, String, String)).toBe('Death save failures will carry over')
    expect(setCarryDeathFailures(on.state, true, 6)).toBeNull()
  })
})
