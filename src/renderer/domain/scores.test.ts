import { NO_MODIFIERS } from './modifiers'
import { describe, expect, it } from 'vitest'
import { emptyScoreChanges, type ScoreChanges, type ScoreEffect, type ScoreEffectKind } from '@shared/constants'
import { parsePlayState, type PlayState } from '@shared/schema'
import type { AbilitySet } from '@shared/types'
import { actionsFor, amulet, catalogWith, effect } from './scores.fixtures'
import { withSaveDc } from './derived'
import { reconcile } from './hydrate'
import { formatLog } from './log'
import { replay } from './replay'
import { addScoreEffect, endScoreEffect, setScoreBase, setScoreItem, setScoreOrder } from './scoreActions'
import { breakdownOf, derivedAc, derivedHpMax, draftKeys, moveInDraft, scoredCharacter, itemKey, stackKeys } from './scores'
import { effectText, scoreLayers } from './scoreText'
import { freshState, runSession } from './testing'
import { takeRest } from './actions'
import { describeDifference } from './stateDiff'

const character = (base: number, sets: AbilitySet[] = []) => ({
  baseAbilities: { str: 10, dex: 10, con: base, int: 10, wis: 10, cha: 10 },
  abilitySets: sets
})
/** Changes as a save from before reordering holds them (`order: null`), so these keep the order such a save was worked out in. */
const changes = (...effects: [ScoreEffectKind, number][]): ScoreChanges => ({
  ...emptyScoreChanges(),
  order: null,
  effects: effects.map(([kind, value], i) => effect({ id: `e${i}`, kind, value }))
})
const conScore = (base: number, sets: AbilitySet[], ...effects: [ScoreEffectKind, number][]): number =>
  breakdownOf(character(base, sets), changes(...effects), 'con').score

describe('effective score', () => {
  it.each<[string, number, AbilitySet[], [ScoreEffectKind, number][], number]>([
    ['base alone', 14, [], [], 14],
    ['an item sets a higher score', 14, [amulet], [], 19],
    ['an item does nothing when the base is already higher', 20, [amulet], [], 20],
    ['an item overrides a reduction', 14, [amulet], [['reduce', 3]], 19],
    ['a reduction from above the item stops at it', 22, [amulet], [['reduce', 10]], 19],
    ['a reduction that leaves the score above the item applies', 22, [amulet], [['reduce', 1]], 21],
    ['a raise is under the item floor', 14, [amulet], [['raise', 2]], 19],
    ['a raise stops at 20', 19, [], [['raise', 4]], 20],
    ['a raise never lowers a base above 20', 22, [], [['raise', 2]], 22],
    ['a floor effect can pass 20', 14, [], [['floor', 23]], 23],
    ['a forced score lowers', 14, [], [['exact', 5]], 5],
    ['an item overrides a forced score', 14, [amulet], [['exact', 5]], 19],
    ['a floor effect overrides a reduction too', 14, [], [['floor', 19], ['reduce', 4]], 19],
    ['the newest forced score wins', 14, [], [['exact', 5], ['exact', 8]], 8],
    ['reductions still apply to a forced score', 14, [], [['exact', 8], ['reduce', 2]], 6],
    ['never below 0', 14, [], [['reduce', 30]], 0],
    ['never above 30', 14, [], [['floor', 30], ['raise', 5]], 30]
  ])('%s', (_name, base, sets, effects, expected) => {
    expect(conScore(base, sets, ...effects)).toBe(expected)
  })

  it('uses the typed base, and drops a switched-off item', () => {
    const off: ScoreChanges = { ...emptyScoreChanges(), base: { con: { value: 12, sheetWas: 14 } }, itemsOff: [itemKey(amulet)] }
    expect(breakdownOf(character(14, [amulet]), off, 'con').score).toBe(12)
  })

  const layersOf = (base: number, sets: AbilitySet[], ...effects: [ScoreEffectKind, number][]) =>
    scoreLayers(breakdownOf(character(base, sets), changes(...effects), 'con')).map((l) => [l.text, l.note])

  it('says which layers have no effect', () => {
    expect(layersOf(20, [amulet])).toEqual([
      ['Base 20', undefined],
      ['Override 19 · Amulet of Health', 'no effect']
    ])
  })

  it('shows effects held off by an item as doing nothing', () => {
    expect(layersOf(14, [amulet], ['reduce', 4])).toEqual([
      ['Base 14', undefined],
      ['−4', 'no effect'],
      ['Override 19 · Amulet of Health', undefined]
    ])
  })

  it('a forced score that brings a high score down to the override counts', () => {
    expect(layersOf(20, [amulet], ['exact', 5])).toEqual([
      ['Base 20', undefined],
      ['Forced 5', undefined],
      ['Override 19 · Amulet of Health', undefined]
    ])
    expect(layersOf(14, [amulet], ['exact', 5])[1]).toEqual(['Forced 5', 'no effect'])
  })

  it('a raise the item floor or the cap swallows is shown as doing nothing', () => {
    expect(layersOf(14, [amulet], ['raise', 2])).toEqual([
      ['Base 14', undefined],
      ['+2', 'no effect'],
      ['Override 19 · Amulet of Health', undefined]
    ])
    expect(layersOf(20, [], ['raise', 2])).toEqual([['Base 20', undefined], ['+2', 'no effect']])
    expect(layersOf(18, [], ['raise', 2], ['raise', 1])).toEqual([['Base 18', undefined], ['+2', undefined], ['+1', 'no effect']])
  })
})

describe('what follows from the scores', () => {
  const catalog = catalogWith({ sets: [amulet], baseCon: 14 })
  const natural = catalogWith({ sets: [], baseCon: 19 })

  it('Constitution moves the maximum by one hit point per level per point of modifier', () => {
    expect(derivedHpMax(catalog.character, emptyScoreChanges())).toBe(52)
    expect(derivedHpMax(natural.character, changes(['reduce', 4]))).toBe(42) // 19 -> 15, modifier +4 -> +2, level 5
    expect(derivedHpMax(catalog.character, { ...emptyScoreChanges(), itemsOff: [itemKey(amulet)] })).toBe(42)
  })

  it('heavy armor ignores Dexterity, up and down', () => {
    const dex = (value: number): ScoreChanges => ({ ...emptyScoreChanges(), effects: [effect({ ability: 'dex', kind: 'exact', value })] })
    expect(derivedAc(catalog.character, dex(4))).toBe(16)
    expect(derivedAc({ ...catalog.character, acDexCap: null }, dex(4))).toBe(13) // sheet DEX 11 (+0), forced 4 (-3)
    expect(derivedAc({ ...catalog.character, acDexCap: 2 }, dex(20))).toBe(18)
  })

  it('fills a save DC from the score in force', () => {
    const breath = { ...catalog.features[0]!, saveDcAbility: 'con' as const, tag: 'DEX save, DC {dc}', description: 'DC {dc}.' }
    const scored = scoredCharacter(natural.character, changes(['reduce', 4]))
    expect(withSaveDc(breath, scored, 0)).toMatchObject({ tag: 'DEX save, DC 13', description: 'DC 13.' })
  })
})

describe('score actions', () => {
  const catalog = catalogWith({ sets: [], baseCon: 19 })
  const amuletCatalog = catalogWith({ sets: [amulet], baseCon: 14 })
  const curse = effect({ id: 'curse', ability: 'con', kind: 'reduce', value: 4, label: 'Mummy' })

  it('a Constitution curse caps hit points, and ending it restores only the maximum', () => {
    const cursed = addScoreEffect(freshState(catalog), catalog, curse, 1)!
    expect(cursed.state.vitals).toMatchObject({ hp: 42, hpMax: 42 })
    expect(cursed.toast).toBe('Constitution 19 → 15 (Mummy). Maximum hit points 52 → 42. Hit points capped at 42; getting the maximum back will not heal them')
    const lifted = endScoreEffect(cursed.state, catalog, 'curse', 2)!
    expect(lifted.state.vitals).toMatchObject({ hp: 42, hpMax: 52 })
    expect(formatLog(lifted.entry)).toBe('Ended: Constitution −4 (Mummy)')
  })

  it('refuses a value out of range, a repeated id and an unknown effect', () => {
    const state = freshState(catalog)
    expect(addScoreEffect(state, catalog, { ...curse, value: 0 }, 1)).toBeNull()
    expect(addScoreEffect(state, catalog, { ...curse, value: 31 }, 1)).toBeNull()
    expect(addScoreEffect(addScoreEffect(state, catalog, curse, 1)!.state, catalog, curse, 2)).toBeNull()
    expect(endScoreEffect(state, catalog, 'nope', 1)).toBeNull()
  })

  it('cuts long text to what the save accepts', () => {
    const long = { ...curse, label: 'x'.repeat(200), until: 'y'.repeat(200) }
    const { state } = addScoreEffect(freshState(catalog), catalog, long, 1)!
    expect(parsePlayState(state).ok).toBe(true)
    expect(state.scoreChanges.effects[0]?.label).toHaveLength(60)
  })

  it('a typed base equal to the sheet is no override', () => {
    const state = freshState(amuletCatalog)
    const typed = setScoreBase(state, amuletCatalog, 'con', 12, 1)!
    expect(typed.state.scoreChanges.base.con).toEqual({ value: 12, sheetWas: 14 })
    expect(setScoreBase(typed.state, amuletCatalog, 'con', null, 2)!.state.scoreChanges.base).toEqual({})
    expect(setScoreBase(state, amuletCatalog, 'con', 14, 1)).toBeNull()
  })

  it('switches a sheet item off and on, never flipping a step already done', () => {
    const state = freshState(amuletCatalog)
    const off = setScoreItem(state, amuletCatalog, itemKey(amulet), false, 1)!
    expect(off.state.vitals.hpMax).toBe(42)
    expect(setScoreItem(off.state, amuletCatalog, itemKey(amulet), false, 2)).toBeNull()
    expect(setScoreItem(off.state, amuletCatalog, itemKey(amulet), true, 2)!.state.vitals.hpMax).toBe(52)
  })

  it('a curse under the amulet changes nothing until the amulet comes off', () => {
    const cursed = addScoreEffect(freshState(amuletCatalog), amuletCatalog, curse, 1, true)!
    expect(cursed.state.vitals).toMatchObject({ hp: 52, hpMax: 52 })
    expect(cursed.toast).toBe('Constitution stays 19 (Mummy)')
    const off = setScoreItem(cursed.state, amuletCatalog, itemKey(amulet), false, 2)!
    expect(off.state.vitals).toMatchObject({ hp: 32, hpMax: 32 }) // 14 - 4 = 10
  })

  it('a long rest ends what says so, heals to the restored maximum and names what is left', () => {
    const state = [
      { ...curse, endsOn: 'long' as const },
      effect({ id: 'wis', ability: 'wis', kind: 'reduce', value: 3 })
    ].reduce((s, e) => addScoreEffect(s, catalog, e, 1)!.state, freshState(catalog))
    const short = takeRest(state, catalog, 'short', 2)
    expect(short.state.scoreChanges.effects).toHaveLength(2)
    const long = takeRest(state, catalog, 'long', 2)
    expect(long.state.scoreChanges.effects.map((e) => e.id)).toEqual(['wis'])
    expect(long.state.vitals).toMatchObject({ hp: 52, hpMax: 52 })
    expect(long.toast).toContain('Constitution −4 (Mummy) has ended')
    expect(long.toast).toContain(`Still on you: ${effectText(effect({ ability: 'wis', kind: 'reduce', value: 3 }))}`)
  })

  it('removing the step that added a mistaken effect gives the hit points back, even after it was ended', () => {
    const { play, stack } = runSession(catalog, actionsFor([{ type: 'scoreEffect', effect: curse }, { type: 'scoreEffectEnd', id: 'curse' }]))
    expect(play.vitals.hp).toBe(42)
    const result = replay(stack, catalog, { kind: 'remove', stepId: 1 })!
    expect(result.state.vitals.hp).toBe(52)
    expect(result.dropped.map((d) => d.reason)).toEqual(['no-longer-needed'])
    expect(describeDifference(play, result.state, catalog)).toEqual(['Hit points: 42 → 52'])
  })
})

describe('loading a save', () => {
  const catalog = catalogWith({ sets: [amulet], baseCon: 14 })

  it('keeps hit points above the seed maximum while a raise is on', () => {
    const base = catalogWith({ sets: [], baseCon: 14 })
    const raised = addScoreEffect(freshState(base), base, effect({ kind: 'floor', ability: 'con', value: 18 }), 1)!.state
    const healed = { ...raised, vitals: { ...raised.vitals, hp: raised.vitals.hpMax } }
    expect(reconcile(healed, base)).toMatchObject({ repaired: false, state: { vitals: { hp: 62, hpMax: 62 } } })
  })

  it('drops an override the re-imported sheet has overtaken, and an item no longer there', () => {
    const state = freshState(catalog)
    const stale: ScoreChanges = { base: { con: { value: 12, sheetWas: 13 }, wis: { value: 8, sheetWas: 14 } }, itemsOff: ['str:Gone'], effects: [], order: {} }
    const { state: fixed } = reconcile({ ...state, scoreChanges: stale }, catalog)
    expect(fixed.scoreChanges).toEqual({ base: { wis: { value: 8, sheetWas: 14 } }, itemsOff: [], effects: [], order: {} })
  })

  it('a missing part does not take the others with it', () => {
    const parsed = parsePlayState({ ...freshState(catalog), scoreChanges: { effects: [effect({ id: 'good' })] } })
    expect(parsed.ok && parsed.state.scoreChanges).toEqual({ base: {}, itemsOff: [], effects: [effect({ id: 'good' })], order: null })
  })

  it('drops one damaged override or effect, not the save or its neighbours', () => {
    const state = freshState(catalog)
    const parsed = parsePlayState({
      ...state,
      scoreChanges: {
        base: { con: { value: 99, sheetWas: 14 }, wis: { value: 8, sheetWas: 14 } },
        itemsOff: 'nonsense',
        effects: [null, { id: 'bad', ability: 'luck' }, effect({ id: 'good' })]
      }
    })
    expect(parsed.ok && parsed.state.scoreChanges).toEqual({
      base: { wis: { value: 8, sheetWas: 14 } },
      itemsOff: [],
      effects: [effect({ id: 'good' })],
      order: null
    })
    const junk = parsePlayState({ ...state, scoreChanges: 'junk' })
    expect(junk.ok && junk.state.scoreChanges).toEqual(emptyScoreChanges())
  })
})

describe('the order of a score', () => {
  const catalog = catalogWith({ sets: [amulet], baseCon: 14 })
  const item = itemKey(amulet)
  const two = effect({ id: 'two', kind: 'reduce', value: 2 })
  const one = effect({ id: 'one', kind: 'reduce', value: 1 })
  const added = (...effects: ScoreEffect[]): PlayState => effects.reduce((s, e) => addScoreEffect(s, catalog, e, 1)!.state, freshState(catalog))
  const con = (state: PlayState) => breakdownOf(catalog.character, state.scoreChanges, 'con')
  const marks = (state: PlayState) => con(state).parts.map((p) => [p.key, p.total, p.idle])

  it('applies a new effect to the item, and lets the item cancel one moved before it', () => {
    const state = added(two, one)
    expect(con(state).score).toBe(16)
    const moved = setScoreOrder(state, catalog, 'con', ['two', item, 'one'], 2)!
    expect(con(moved.state).score).toBe(18)
    expect(marks(moved.state)).toEqual([['two', 12, 'no-effect'], [item, 19, null], ['one', 18, null]])
    expect(moved.state.vitals.hpMax).toBe(52)
    expect(formatLog(moved.entry)).toBe('Rearranged Constitution effects: 18')
    // A later effect still goes on the end.
    const more = addScoreEffect(moved.state, catalog, effect({ id: 'three', value: 3 }), 3)!.state
    expect(stackKeys(catalog.character, more.scoreChanges, 'con')).toEqual(['two', item, 'one', 'three'])
  })

  it('places an effect the item cancels in the same step, without costing hit points', () => {
    const result = addScoreEffect(freshState(catalog), catalog, two, 1, true)!
    expect(stackKeys(catalog.character, result.state.scoreChanges, 'con')).toEqual(['two', item])
    expect(result.state.vitals).toMatchObject({ hp: 52, hpMax: 52 })
  })

  it('is nothing to do when the order does not change', () => {
    const state = added(two)
    expect(setScoreOrder(state, catalog, 'con', [item, 'two'], 2)).toBeNull()
    expect(setScoreOrder(state, catalog, 'con', ['gone'], 2)).toBeNull()
  })

  it('keeps the old numbers for a save from before reordering', () => {
    const state = added(two)
    const old = { ...state, scoreChanges: { base: {}, itemsOff: [], effects: [two] } }
    const parsed = parsePlayState(old)
    if (!parsed.ok) throw new Error('did not load')
    const { state: loaded } = reconcile(parsed.state, catalog)
    expect(loaded.scoreChanges.order).toEqual({ con: ['two', item] })
    expect(con(loaded).score).toBe(19)
  })

  it('does not rearrange a save made after, however often it is loaded', () => {
    const parsed = parsePlayState(added(two))
    if (!parsed.ok) throw new Error('did not load')
    expect(con(reconcile(parsed.state, catalog).state).score).toBe(17)
  })

  it('a damaged order costs only the order', () => {
    const parsed = parsePlayState({ ...freshState(catalog), scoreChanges: { effects: [two], order: 'junk' } })
    expect(parsed.ok && parsed.state.scoreChanges).toMatchObject({ effects: [two], order: {} })
  })

  it('forgets the place of an ended effect', () => {
    const moved = setScoreOrder(added(two, one), catalog, 'con', ['two', item, 'one'], 2)!.state
    expect(endScoreEffect(moved, catalog, 'two', 3)!.state.scoreChanges.order).toEqual({ con: [item, 'one'] })
  })

  it('a switched-off item keeps its place', () => {
    const moved = setScoreOrder(added(two, one), catalog, 'con', ['two', item, 'one'], 2)!.state
    const off = setScoreItem(moved, catalog, item, false, 3)!.state
    expect(con(off).score).toBe(11)
    expect(con(setScoreItem(off, catalog, item, true, 4)!.state).score).toBe(18)
  })

  it('marks one of two equal overrides, and both reductions an item covers', () => {
    const floor = effect({ id: 'floor', kind: 'floor', value: 19 })
    expect(marks(added(floor)).map(([, , idle]) => idle)).toEqual([null, 'no-effect'])
    const covered = setScoreOrder(added(two, one), catalog, 'con', ['two', 'one', item], 2)!.state
    expect(marks(covered).map(([, , idle]) => idle)).toEqual(['no-effect', 'no-effect', null])
  })

  it('puts a draft aside once the stack it was made from changes', () => {
    const committed = [item, 'two']
    const draft = moveInDraft(committed, committed, 0, 1)!
    expect(draftKeys(draft, committed)).toEqual(['two', item])
    expect(draftKeys(draft, [item, 'two', 'one'])).toBeNull()
    expect(moveInDraft(committed, draft.keys, 0, 1)).toBeNull()
  })

  it('replays an order after an effect it names is removed', () => {
    const calls = actionsFor([
      { type: 'scoreEffect', effect: two },
      { type: 'scoreEffect', effect: one },
      { type: 'scoreOrder', ability: 'con', order: ['two', item, 'one'] }
    ])
    const { stack } = runSession(catalog, calls)
    const result = replay(stack, catalog, { kind: 'remove', stepId: 2 })!
    expect(stackKeys(catalog.character, result.state.scoreChanges, 'con')).toEqual(['two', item])
    expect(result.state.vitals.hpMax).toBe(52)
  })
})
