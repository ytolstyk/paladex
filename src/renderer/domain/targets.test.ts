import { TARGET_MAX } from '@shared/constants'
import { parsePlayState } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { replay, stepsOf } from './replay'
import { describeDifference } from './stateDiff'
import type { Call } from './steps'
import { affectsOthers, knownNames, setTarget, targetOf, toggleName } from './targets'
import { bless, freshState, runSession, smite, spell, testCatalog } from './testing'

const catalog = testCatalog()
const T = 10_000
const at = (calls: Call[]) => calls.map((call, i) => ({ call, t: (i + 1) * T }))
const name = (spellId: string, castAt: number | null, target: string): Call => ({ type: 'target', spellId, at: castAt, target })
const timerOf = (play: ReturnType<typeof freshState>, spellId: string) => play.timers.find((t) => t.spellId === spellId)
const castsOf = (play: ReturnType<typeof freshState>) => play.log.filter((e) => e.kind === 'cast')

describe('naming who a spell is on', () => {
  it('is offered only for spells that reach someone else', () => {
    expect(affectsOthers(spell({ targets: ['self'] }))).toBe(false)
    expect(affectsOthers(spell({ targets: ['self', 'ally'] }))).toBe(true)
    expect(affectsOthers(spell({ targets: ['enemy'] }))).toBe(true)
  })

  it('writes the name on the running timer and the cast line', () => {
    const { play } = runSession(catalog, at([{ type: 'cast', spellId: bless.id }, name(bless.id, T, '  Aria ')]))
    expect(timerOf(play, bless.id)?.target).toBe('Aria')
    expect(castsOf(play)[0]?.target).toBe('Aria')
    expect(targetOf(play, bless.id, T)).toBe('Aria')
    expect(play.log.at(-1)).toMatchObject({ kind: 'target', spellId: bless.id, at: T, target: 'Aria' })
  })

  it('names an instantaneous spell on its cast line alone', () => {
    const { play } = runSession(catalog, at([{ type: 'cast', spellId: smite.id }, name(smite.id, T, 'Goblin')]))
    expect(castsOf(play)[0]?.target).toBe('Goblin')
  })

  it('names a marked concentration on its timer, and never an older cast of the same spell', () => {
    const calls: Call[] = [{ type: 'cast', spellId: bless.id }, { type: 'dropConcentration', spellId: bless.id }, { type: 'concentrate', spellId: bless.id }]
    const { play } = runSession(catalog, at([...calls, name(bless.id, 3 * T, 'Aria')]))
    expect(timerOf(play, bless.id)?.target).toBe('Aria')
    expect(castsOf(play)[0]?.target).toBeUndefined()
    // A prompt left over from the first casting writes to that cast's line, not to the newer timer.
    const late = setTarget(play, bless.id, T, 'Borin', 9 * T)
    expect(timerOf(late!.state, bless.id)?.target).toBe('Aria')
    expect(castsOf(late!.state)[0]?.target).toBe('Borin')
  })

  it('still names a timer whose cast line has left the log', () => {
    const { play } = runSession(catalog, at([{ type: 'cast', spellId: bless.id }]))
    const result = setTarget({ ...play, log: [] }, bless.id, T, 'Aria', 2 * T)
    expect(timerOf(result!.state, bless.id)?.target).toBe('Aria')
  })

  it('clears by removing the key, and does nothing when there is nothing to change', () => {
    const { play } = runSession(catalog, at([{ type: 'cast', spellId: bless.id }, name(bless.id, T, 'Aria')]))
    const cleared = setTarget(play, bless.id, T, '', 9 * T)!.state
    expect(timerOf(cleared, bless.id)).not.toHaveProperty('target')
    expect(castsOf(cleared)[0]).not.toHaveProperty('target')
    expect(setTarget(play, bless.id, T, 'Aria', 9 * T)).toBeNull()
    expect(setTarget(play, bless.id, 99, 'Borin', 9 * T)).toBeNull()
    expect(targetOf(play, bless.id, 99)).toBeNull()
  })

  it('keeps one log line and one undo step for a quick re-name', () => {
    const calls = [{ call: { type: 'cast', spellId: bless.id } as Call, t: T }]
    const renames = [{ call: name(bless.id, T, 'Ari'), t: 2 * T }, { call: name(bless.id, T, 'Aria'), t: 2 * T + 500 }]
    const { play, stack } = runSession(catalog, [...calls, ...renames])
    expect(play.log.filter((e) => e.kind === 'target')).toHaveLength(1)
    expect(stack).toHaveLength(2)
  })

  it('drops the name when the cast is removed from the history', () => {
    const { stack } = runSession(catalog, at([{ type: 'cast', spellId: bless.id }, name(bless.id, T, 'Aria')]))
    const result = replay(stack, catalog, { kind: 'remove', stepId: stepsOf(stack)[0]!.id })
    expect(result?.dropped.map((d) => d.reason)).toEqual(['no-longer-needed'])
    expect(result?.state.timers).toEqual([])
  })

  it('says what a correction does to the name', () => {
    const { play } = runSession(catalog, at([{ type: 'cast', spellId: bless.id }]))
    const after = setTarget(play, bless.id, T, 'Aria', 2 * T)!.state
    expect(describeDifference(play, after, catalog)).toContain('Bless is on: none → Aria')
  })

  it('cuts a long name, and survives the save', () => {
    const { play } = runSession(catalog, at([{ type: 'cast', spellId: bless.id }, name(bless.id, T, 'x'.repeat(200))]))
    expect(timerOf(play, bless.id)?.target).toHaveLength(TARGET_MAX)
    const parsed = parsePlayState(JSON.parse(JSON.stringify(play)))
    expect(parsed.ok && parsed.state).toEqual(play)
  })

  it('drops a damaged name, not the timer or the line', () => {
    const { play } = runSession(catalog, at([{ type: 'cast', spellId: bless.id }]))
    const raw = JSON.parse(JSON.stringify(play))
    raw.timers[0].target = 7
    raw.log.at(-1).target = 'x'.repeat(500)
    const parsed = parsePlayState(raw)
    expect(parsed.ok && parsed.state.timers).toHaveLength(1)
    expect(parsed.ok && parsed.state.log.at(-1)?.target).toBeUndefined()
  })
})

describe('the name chips', () => {
  it('adds a name, takes it out again, and never cuts one in half', () => {
    expect(toggleName('', 'Aria')).toBe('Aria')
    expect(toggleName('Aria,Borin', 'aria')).toBe('Borin')
    expect(toggleName('Aria', 'Borin')).toBe('Aria, Borin')
    expect(toggleName('x'.repeat(TARGET_MAX - 2), 'Borin')).toBe('x'.repeat(TARGET_MAX - 2))
  })

  it('offers single names used before, newest first, once each', () => {
    const { play } = runSession(
      catalog,
      at([
        { type: 'cast', spellId: smite.id },
        name(smite.id, T, 'Goblin, Aria'),
        { type: 'cast', spellId: bless.id },
        name(bless.id, 3 * T, 'aria, Borin')
      ])
    )
    expect(knownNames(play, 6)).toEqual(['aria', 'Borin', 'Goblin'])
    expect(knownNames(play, 2)).toEqual(['aria', 'Borin'])
  })
})
