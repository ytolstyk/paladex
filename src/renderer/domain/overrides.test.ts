import { describe, expect, it } from 'vitest'
import { OVERRIDE_STATS, TARGET_MAX } from '@shared/constants'
import { PlayStateSchema, parsePlayState } from '@shared/schema'
import { reconcile } from './hydrate'
import { formatLog } from './log'
import { initiativeTotal, modifiersOf, spellNumbers, sum } from './modifiers'
import { setOverride } from './overrideActions'
import { sheetNumber } from './overrides'
import { addScoreEffect } from './scoreActions'
import { scoredCharacter } from './scores'
import { setCondition, setConditionSource } from './tableActions'
import { freshState, testCatalog } from './testing'

const catalog = testCatalog()
const state0 = freshState(catalog)
const scoredOf = (play: typeof state0) => scoredCharacter(catalog.character, play.scoreChanges)
const modsOf = (play: typeof state0) => modifiersOf(scoredOf(play), play)

describe('setOverride', () => {
  it('moves speed, and effects like exhaustion still apply on top', () => {
    const set = setOverride(state0, catalog, 'speed', 40, 1)!.state
    expect(modsOf(set).speed.total).toBe(40)
    expect(modsOf({ ...set, exhaustion: 1 }).speed.total).toBe(35)
    expect(modsOf(setCondition(set, catalog, 'grappled', true, 2)!.state).speed.total).toBe(0)
  })

  it('is an offset: a later curse still moves the number', () => {
    const dc = sheetNumber(catalog.character, 'spellDc')
    const set = setOverride(state0, catalog, 'spellDc', dc + 2, 1)!.state
    const hp = setOverride(set, catalog, 'hpMax', 60, 2)!.state
    expect(spellNumbers(scoredOf(hp), modsOf(hp)).dc).toBe(dc + 2)
    const effect = { id: 'e1', ability: 'cha', kind: 'reduce', value: 4, label: '', until: '', endsOn: null } as const
    const cursed = addScoreEffect(hp, catalog, effect, 3)!.state
    expect(spellNumbers(scoredOf(cursed), modsOf(cursed)).dc).toBe(dc)
    const drained = addScoreEffect(cursed, catalog, { ...effect, id: 'e2', ability: 'con' }, 4)!.state
    expect(drained.vitals.hpMax).toBe(60 - 2 * catalog.character.level)
  })

  it('moves the number in force for every stat', () => {
    const inForce = (play: typeof state0) => {
      const mods = modsOf(play)
      const { dc, attack } = spellNumbers(scoredOf(play), mods)
      return { speed: mods.speed.total, ac: play.vitals.ac, hpMax: play.vitals.hpMax, initiative: initiativeTotal(scoredOf(play), mods), spellDc: dc, spellAttack: attack }
    }
    for (const stat of OVERRIDE_STATS) {
      const set = setOverride(state0, catalog, stat, sheetNumber(catalog.character, stat) + 3, 1)!.state
      expect(inForce(set)[stat]).toBe(inForce(state0)[stat] + 3)
    }
  })

  it('adds to the initiative roll, not to other checks', () => {
    const base = sheetNumber(catalog.character, 'initiative')
    const set = setOverride(state0, catalog, 'initiative', base + 5, 1)!.state
    expect(sum(modsOf(set).initiative)).toBe(5)
    expect(sum(modsOf(set).checks)).toBe(0)
  })

  it('caps hit points under a lower maximum and says so; reset does not give them back', () => {
    const low = setOverride(state0, catalog, 'hpMax', 10, 1)!
    expect(low.state.vitals).toMatchObject({ hp: 10, hpMax: 10 })
    expect(low.toast).toBe('Hit points 52 → 10')
    const reset = setOverride(low.state, catalog, 'hpMax', null, 2)!
    expect(reset.state.vitals).toMatchObject({ hp: 10, hpMax: 52 })
    expect(formatLog(reset.entry)).toBe("Maximum hit points back to the sheet's")
  })

  it('treats the sheet number as no override, and refuses junk and no-ops', () => {
    expect(setOverride(state0, catalog, 'ac', 16, 1)).toBeNull()
    for (const bad of [-1, 2.5, 1000, Number.NaN]) expect(setOverride(state0, catalog, 'ac', bad, 1)).toBeNull()
    const set = setOverride(state0, catalog, 'ac', 19, 1)!.state
    expect(set.vitals.ac).toBe(19)
    expect(setOverride(set, catalog, 'ac', 19, 2)).toBeNull()
    expect(setOverride(set, catalog, 'ac', 16, 2)!.state.overrides).toEqual({})
  })

  it('is dropped by reconcile when the sheet number has changed', () => {
    const stale = { ...state0, overrides: { speed: { value: 40, sheetWas: 25 } } }
    expect(reconcile(stale, catalog).state.overrides).toEqual({})
    const kept = setOverride(state0, catalog, 'speed', 40, 1)!.state
    expect(reconcile(kept, catalog).state).toEqual(kept)
  })
})

describe('who caused a condition', () => {
  const charmed = setCondition(state0, catalog, 'charmed', true, 1)!.state

  it('names an active condition only, and the name leaves with it', () => {
    expect(setConditionSource(state0, 'charmed', 'Strahd', 2)).toBeNull()
    const named = setConditionSource(charmed, 'charmed', '  Strahd ', 2)!
    expect(named.state.conditionSources).toEqual({ charmed: 'Strahd' })
    expect(formatLog(named.entry)).toBe('Charmed: from Strahd')
    const off = setCondition(named.state, catalog, 'charmed', false, 3)!
    expect(off.state.conditionSources).toEqual({})
    expect(formatLog(off.entry)).toBe('No longer Charmed (Strahd)')
  })

  it('replaces the line on a retype, but never another condition’s', () => {
    const both = setCondition(charmed, catalog, 'prone', true, 2)!.state
    const a = setConditionSource(both, 'charmed', 'Str', 10)!.state
    const b = setConditionSource(a, 'charmed', 'Strahd', 11)!.state
    const c = setConditionSource(b, 'prone', 'a wolf', 12)!.state
    expect(c.log.filter((e) => e.kind === 'condition-source').map((e) => e.target)).toEqual(['Strahd', 'a wolf'])
  })

  it('keeps a name of the full length through the schema', () => {
    const long = 'x'.repeat(TARGET_MAX)
    const named = setConditionSource(charmed, 'charmed', long, 2)!.state
    const parsed = PlayStateSchema.parse(JSON.parse(JSON.stringify(named)))
    expect(parsed.conditionSources.charmed).toBe(long)
    expect(parsed.log.at(-1)?.target).toBe(long)
  })

  it('loads an older save, drops damaged entries, and reconcile drops a name with no condition', () => {
    const old = JSON.parse(JSON.stringify(state0))
    delete old.overrides
    delete old.conditionSources
    const parsed = parsePlayState(old)
    expect(parsed.ok && parsed.state.overrides).toEqual({})
    expect(parsed.ok && parsed.state.conditionSources).toEqual({})
    const damaged = PlayStateSchema.parse({ ...old, overrides: { speed: { value: 'x', sheetWas: 30 }, ac: { value: 18, sheetWas: 16 } }, conditionSources: { charmed: 5, prone: 'wolf' } })
    expect(damaged.overrides).toEqual({ ac: { value: 18, sheetWas: 16 } })
    expect(damaged.conditionSources).toEqual({ prone: 'wolf' })
    expect(reconcile(damaged, catalog).state.conditionSources).toEqual({})
  })
})
