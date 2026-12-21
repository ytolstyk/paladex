import { describe, expect, it } from 'vitest'
import { emptyDeathSaves, emptyTurn } from './constants'
import { parsePlayState } from './schema'

/** A save from before the turn tracked the action, movement and reaction: the `turn` object has only the first three fields. */
const oldSave = {
  schemaVersion: 1,
  vitals: { hp: 40, hpMax: 52, ac: 16 },
  turn: { slotSpellCast: true, bonusActionSpent: false, castsSinceNewTurn: 2 }
}

describe('play state schema', () => {
  it('loads a save that predates the action, move and reaction flags, with them off', () => {
    const parsed = parsePlayState(oldSave)
    expect(parsed.ok && parsed.state.turn).toEqual({ ...emptyTurn(), slotSpellCast: true, castsSinceNewTurn: 2 })
  })

  it('loads a save with no turn at all', () => {
    const parsed = parsePlayState({ schemaVersion: 1, vitals: oldSave.vitals })
    expect(parsed.ok && parsed.state.turn).toEqual(emptyTurn())
  })

  it('keeps the new flags through a round trip', () => {
    const turn = { ...emptyTurn(), actionSpent: true, moved: true, reactionSpent: true }
    const parsed = parsePlayState({ ...oldSave, turn })
    expect(parsed.ok && parsed.state.turn).toEqual(turn)
  })

  it('reads a turn-step log entry, and refuses a step it does not know', () => {
    const entry = { t: 1, kind: 'turn-step', step: 'reaction', on: true }
    expect(parsePlayState({ ...oldSave, log: [entry] }).ok).toBe(true)
    expect(parsePlayState({ ...oldSave, log: [{ ...entry, step: 'dance' }] }).ok).toBe(false)
  })

  it('loads a save that predates timers with none running', () => {
    const parsed = parsePlayState(oldSave)
    expect(parsed.ok && parsed.state.timers).toEqual([])
  })

  it('keeps a timer through a round trip, and drops a damaged one without losing the save', () => {
    const good = { spellId: 'spell:bless', remaining: 30, total: 60 }
    const parsed = parsePlayState({ ...oldSave, timers: [good, { spellId: 'spell:x', remaining: -1, total: 60 }, 'junk', { spellId: 'spell:y', remaining: 90, total: 60 }] })
    expect(parsed.ok && parsed.state.timers).toEqual([good, { spellId: 'spell:y', remaining: 60, total: 60 }])
  })

  it('reads a timer-end log entry', () => {
    expect(parsePlayState({ ...oldSave, log: [{ t: 1, kind: 'timer-end', spellId: 'spell:bless' }] }).ok).toBe(true)
  })

  it('loads a save that predates death saves with none marked', () => {
    const parsed = parsePlayState(oldSave)
    expect(parsed.ok && parsed.state.deathSaves).toEqual(emptyDeathSaves())
  })

  it('keeps death saves through a round trip, and reads a damaged tally as none without losing the save', () => {
    const kept = parsePlayState({ ...oldSave, deathSaves: { successes: 2, failures: 1 } })
    expect(kept.ok && kept.state.deathSaves).toEqual({ successes: 2, failures: 1 })
    const damaged = parsePlayState({ ...oldSave, deathSaves: { successes: 7, failures: 'x' } })
    expect(damaged.ok && damaged.state.deathSaves).toEqual(emptyDeathSaves())
    for (const junk of [null, 'x', 5, []]) {
      const parsed = parsePlayState({ ...oldSave, deathSaves: junk })
      expect(parsed.ok && parsed.state.deathSaves, String(junk)).toEqual(emptyDeathSaves())
    }
  })

  it('reads the carry-over switch as off unless it is true', () => {
    for (const [value, expected] of [[undefined, false], ['yes', false], [true, true]] as const) {
      const parsed = parsePlayState({ ...oldSave, carryDeathFailures: value })
      expect(parsed.ok && parsed.state.carryDeathFailures, String(value)).toBe(expected)
    }
    expect(parsePlayState({ ...oldSave, log: [{ t: 1, kind: 'death-save-carry', on: true }] }).ok).toBe(true)
  })

  it('reads remembered failures that are not 0 to 2 as none, without losing the save', () => {
    for (const [value, expected] of [[undefined, 0], [2, 2], [3, 0], [-1, 0], ['x', 0]] as const) {
      const parsed = parsePlayState({ ...oldSave, rememberedFailures: value })
      expect(parsed.ok && parsed.state.rememberedFailures, String(value)).toBe(expected)
    }
  })

  it('reads a death-save log entry, and refuses a tally it does not know', () => {
    const entry = { t: 1, kind: 'death-save', save: 'failure', on: true, amount: 2 }
    expect(parsePlayState({ ...oldSave, log: [entry] }).ok).toBe(true)
    expect(parsePlayState({ ...oldSave, log: [{ ...entry, save: 'draw' }] }).ok).toBe(false)
  })
})
