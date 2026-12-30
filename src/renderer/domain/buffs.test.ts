import type { Buff, ConditionId } from '@shared/constants'
import { parsePlayState, type PlayState } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { adjustHp, castSpell, dropConcentration, endTimer, markConcentration, startNewTurn, takeRest } from './actions'
import { addBuff, endBuff } from './buffActions'
import { BUFF_PRESETS, needsChoice, offeredPresets, ownCasting } from './buffs'
import { durationSeconds } from './duration'
import { withSaveDc } from './derived'
import { reconcile } from './hydrate'
import { auraBonus, modifiersOf, saveTag, sum } from './modifiers'
import { runCall } from './steps'
import { setCondition, setExhaustion } from './tableActions'
import { freshState, spell, testCatalog, weapon } from './testing'
import seed from '../../../data/havel.character.json'

const faith = spell({ id: 'spell:shield-of-faith', name: 'Shield of Faith', concentration: true, duration: '10 minutes', castTime: 'bonus' })
const aid = spell({ id: 'spell:aid', name: 'Aid', level: 2, duration: '8 hours' })
const hold = spell({ id: 'spell:hold-person', name: 'Hold Person', level: 2, concentration: true, duration: '1 minute' })
const plain = weapon({ id: 'weapon:plain' })
const magic = weapon({ id: 'weapon:magic', magic: true })
const catalog = testCatalog([faith, aid, hold], undefined, [plain, magic])
const state0 = freshState(catalog)
const hpMax = state0.vitals.hpMax
const ac = state0.vitals.ac

const buff = (over: Partial<Buff> = {}): Buff => ({
  id: 'b1', label: 'Curse', until: '', endsOn: null, preset: null, spellId: null, weaponId: null, mods: [{ stat: 'ac', value: -1 }], ...over
})
const faithOnMe = buff({ id: 'sof', label: 'Shield of Faith', preset: 'shield-of-faith', spellId: faith.id, mods: [{ stat: 'ac', value: 2 }] })
const aidOnMe = buff({ id: 'aid', label: 'Aid', preset: 'aid', spellId: aid.id, mods: [{ stat: 'hpMax', value: 5 }] })
const add = (state: PlayState, b: Buff): PlayState => addBuff(state, catalog, b, 1)!.state
const cast = (state: PlayState, id: string): PlayState => castSpell(state, catalog, id, undefined, 1)!.state
const shielded = (): PlayState => add(cast(state0, faith.id), faithOnMe)

describe('adding and ending effects', () => {
  it('moves AC and maximum hit points, and gives them back', () => {
    const on = add(state0, buff({ mods: [{ stat: 'ac', value: 2 }, { stat: 'hpMax', value: -10 }] }))
    expect(on.vitals).toMatchObject({ ac: ac + 2, hpMax: hpMax - 10, hp: hpMax - 10 })
    const off = endBuff(on, catalog, 'b1', 2)!.state
    expect(off.vitals).toMatchObject({ ac, hpMax, hp: hpMax - 10 })
  })

  it('never writes numbers a save cannot hold', () => {
    const on = add(add(state0, buff({ mods: [{ stat: 'ac', value: -20 }, { stat: 'hpMax', value: -999 }] })), buff({ id: 'b2' }))
    expect(on.vitals).toMatchObject({ ac: 0, hpMax: 1, hp: 1 })
    expect(parsePlayState(on).ok).toBe(true)
  })

  it('refuses a second of the same spell, a bad amount, and a magic weapon for Magic Weapon', () => {
    expect(addBuff(shielded(), catalog, { ...faithOnMe, id: 'other', spellId: null }, 2)).toBeNull()
    expect(addBuff(state0, catalog, buff({ mods: [{ stat: 'ac', value: 0 }] }), 1)).toBeNull()
    const enchant = buff({ preset: 'magic-weapon', label: 'Magic Weapon', mods: [{ stat: 'attack', value: 1 }] })
    expect(addBuff(state0, catalog, enchant, 1)).toBeNull()
    expect(addBuff(state0, catalog, { ...enchant, weaponId: magic.id }, 1)).toBeNull()
    expect(addBuff(state0, catalog, { ...enchant, weaponId: plain.id }, 1)).not.toBeNull()
  })

  it('keeps a note with no numbers', () => {
    expect(add(state0, buff({ label: 'Disadvantage on Perception', mods: [] })).buffs).toHaveLength(1)
  })

  it('builds the player\'s own casting from a preset', () => {
    const own = { ...ownCasting(BUFF_PRESETS[0]!), id: 'own' }
    expect(addBuff(cast(state0, faith.id), catalog, own, 1)!.state.vitals.ac).toBe(ac + 2)
    expect(needsChoice(BUFF_PRESETS[0]!)).toBe(false)
  })

  it('ties one to a spell only while that spell is running', () => {
    expect(addBuff(state0, catalog, faithOnMe, 1)).toBeNull()
    expect(offeredPresets(cast(state0, faith.id)).map((p) => p.id)).toEqual(['shield-of-faith'])
    expect(offeredPresets(shielded())).toEqual([])
  })
})

describe('a tied effect ends with its spell', () => {
  const endings: [string, (s: PlayState) => PlayState][] = [
    ['dropping concentration', (s) => dropConcentration(s, catalog, 2)!.state],
    ['falling to 0 hit points', (s) => adjustHp(s, catalog, -999, 2)!.state],
    ['End timer', (s) => endTimer(s, catalog, faith.id, 2)!.state],
    ['concentrating on something else', (s) => markConcentration(s, catalog, hold.id, 2)!.state],
    ['casting another concentration spell', (s) => cast(s, hold.id)],
    ['being incapacitated', (s) => setCondition(s, catalog, 'stunned', true, 2)!.state],
    ['dying of exhaustion', (s) => setExhaustion(s, catalog, 6, 2)!.state],
    ['running out over turns', (s) => startNewTurn(s, catalog, 2, 600)!.state],
    ['a short rest', (s) => takeRest(s, catalog, 'short', 2).state],
    ['recasting it', (s) => cast(s, faith.id)]
  ]
  it.each(endings)('%s', (_name, end) => {
    const after = end(shielded())
    expect(after.buffs).toEqual([])
    expect(after.vitals.ac).toBe(ac)
  })

  it('says so, with the number that moved', () => {
    const result = runCall(shielded(), catalog, { type: 'dropConcentration', spellId: faith.id }, 2)!
    expect(result.notes?.join(' ')).toContain(`Shield of Faith ended (AC ${ac + 2} → ${ac})`)
  })

  it('is dropped from a save whose spell is not running', () => {
    expect(reconcile({ ...shielded(), timers: [] }, catalog).state).toMatchObject({ buffs: [], vitals: { ac } })
  })
})

describe('Aid', () => {
  it('raises current hit points with the maximum, even at full', () => {
    const on = add(cast(state0, aid.id), aidOnMe)
    expect(on.vitals).toMatchObject({ hp: hpMax + 5, hpMax: hpMax + 5 })
  })

  it('gets a fallen character up, and does nothing for a dead one', () => {
    const casted = cast(state0, aid.id)
    const down = adjustHp(casted, catalog, -999, 1)!.state
    const up = add({ ...down, deathSaves: { successes: 1, failures: 1 } }, aidOnMe)
    expect(up.vitals.hp).toBe(5)
    expect(up.deathSaves).toEqual({ successes: 0, failures: 0 })
    expect(addBuff({ ...down, deathSaves: { successes: 0, failures: 3 } }, catalog, aidOnMe, 2)).toBeNull()
  })

  it('stays on the player, without healing again, when cast again on someone else', () => {
    const on = add(cast(state0, aid.id), aidOnMe)
    const hurt = adjustHp(on, catalog, -10, 2)!.state
    const again = cast(hurt, aid.id)
    expect(again.buffs).toMatchObject([{ preset: 'aid', spellId: null, endsOn: 'long' }])
    expect(again.vitals).toMatchObject({ hp: hurt.vitals.hp, hpMax: hpMax + 5 })
  })

  it('ends at a long rest, leaving a full ordinary maximum', () => {
    const rested = takeRest(add(cast(state0, aid.id), aidOnMe), catalog, 'long', 2).state
    expect(rested.buffs).toEqual([])
    expect(rested.vitals).toMatchObject({ hp: hpMax, hpMax })
  })
})

describe('rests', () => {
  it('end what they should, and a long rest heals to the restored maximum', () => {
    const cursed = add(add(state0, buff({ endsOn: 'long', mods: [{ stat: 'hpMax', value: -10 }] })), buff({ id: 'b2', label: 'Ward', endsOn: null }))
    expect(takeRest(cursed, catalog, 'short', 2).state.buffs).toHaveLength(2)
    const long = takeRest(cursed, catalog, 'long', 2)
    expect(long.state.buffs.map((b) => b.id)).toEqual(['b2'])
    expect(long.state.vitals.hp).toBe(hpMax)
    expect(long.toast).toContain('Curse')
  })
})

describe('effects that end as a side effect', () => {
  it('are logged, so the history has the matching end', () => {
    const result = runCall(shielded(), catalog, { type: 'dropConcentration', spellId: faith.id }, 2)!
    expect(result.state.log.at(-1)).toMatchObject({ kind: 'buff', on: false, label: 'Shield of Faith' })
  })
})

describe('modifiersOf', () => {
  const at6 = { ...catalog.character, level: 6, abilities: { ...catalog.character.baseAbilities, cha: 16 }, speed: 30 }
  const play = (over: Partial<PlayState> = {}): PlayState => ({ ...state0, ...over })

  it('adds the aura to saves from level 6, and not while incapacitated or down', () => {
    expect(auraBonus({ ...at6, level: 5 }, play())).toBe(0)
    expect(sum(modifiersOf(at6, play()).saves.wis)).toBe(3)
    expect(auraBonus(at6, play({ conditions: ['stunned'] }))).toBe(0)
    expect(auraBonus(at6, play({ vitals: { ...state0.vitals, hp: 0 } }))).toBe(0)
  })

  it('adds effects and exhaustion where each belongs', () => {
    const mods = modifiersOf(
      { ...at6, level: 5 },
      play({ exhaustion: 1, buffs: [buff({ mods: [{ stat: 'save-dex', value: 2 }, { stat: 'attack', value: 1 }, { stat: 'spellDc', value: 1 }] })] })
    )
    expect([sum(mods.saves.dex), sum(mods.saves.wis), sum(mods.weaponAttack(plain.id)), sum(mods.unarmed), sum(mods.spellDc)]).toEqual([0, -2, -1, -2, 1])
    expect(mods.speed.total).toBe(25)
  })

  it('narrows only weapon numbers to the chosen weapon', () => {
    const both = buff({ weaponId: plain.id, mods: [{ stat: 'attack', value: 1 }, { stat: 'ac', value: 1 }] })
    expect(add(state0, both).vitals.ac).toBe(ac + 1)
    expect(sum(modifiersOf(at6, play({ buffs: [both] })).weaponAttack(magic.id))).toBe(0)
  })

  it('keeps a one-weapon bonus to that weapon', () => {
    const mods = modifiersOf(at6, play({ buffs: [buff({ weaponId: plain.id, mods: [{ stat: 'damage', value: 1 }] })] }))
    expect([sum(mods.weaponDamage(plain.id)), sum(mods.weaponDamage(magic.id))]).toEqual([1, 0])
  })

  it.each(['grappled', 'restrained', 'paralyzed'] as ConditionId[])('stops movement when %s', (condition) => {
    expect(modifiersOf(at6, play({ conditions: [condition] })).speed.total).toBe(0)
  })

  it('tags the saves a condition takes over', () => {
    expect(saveTag('str', ['stunned'])?.kind).toBe('auto-fail')
    expect(saveTag('dex', ['restrained'])?.kind).toBe('disadvantage')
    expect(saveTag('wis', ['stunned'])).toBeNull()
  })

  it('moves a feature DC only when it uses the spellcasting ability', () => {
    const feature = { saveDcAbility: 'cha', tag: 'DC {dc}' } as Parameters<typeof withSaveDc>[0]
    const who = { ...at6, proficiencyBonus: 3, spellcastingAbility: 'cha' as const }
    expect(withSaveDc(feature, who, 2).tag).toBe('DC 16')
    expect(withSaveDc({ ...feature, saveDcAbility: 'con' }, { ...who, abilities: { ...who.abilities, con: 10 } }, 2).tag).toBe('DC 11')
  })
})

describe('saved effects', () => {
  it('drop a damaged entry, never the save', () => {
    const parsed = parsePlayState({ ...state0, buffs: [buff(), { id: 'bad' }, buff({ id: 'b2', mods: [{ stat: 'ac', value: 999 }] })] })
    expect(parsed.ok && parsed.state.buffs.map((b) => [b.id, b.mods.length])).toEqual([['b1', 1], ['b2', 0]])
    const { buffs: _none, ...older } = state0
    expect(parsePlayState(older).ok).toBe(true)
  })
})

describe('presets', () => {
  it('name spells on the sheet whose duration a timer can follow', () => {
    for (const preset of BUFF_PRESETS) {
      const found = seed.character.spells.find((s) => s.id === preset.spellId)
      expect(found, preset.id).toBeDefined()
      expect(durationSeconds(found!.duration), preset.id).toBeGreaterThan(0)
    }
  })
})
