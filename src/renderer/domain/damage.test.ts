import { describe, expect, it } from 'vitest'
import { seed } from '@/data/character'
import { createCatalog } from './catalog'
import { betterRoll, damageGroups, damageSetup, facesByGroup, SAVAGE_ATTACKER_TRAIT, smitePayment, smiteThisTurn, TOGGLED_RIDERS, totalDamage, type ChosenRider, type DamageInput } from './damage'
import { seedPlayState } from './hydrate'
import { modifiersOf } from './modifiers'
import { NO_DAMAGE_RIDERS, RIDER_DICE } from './riderDice'
import { scoredCharacter } from './scores'
import { weapon } from './testing'

const catalog = createCatalog(seed)
const play = seedPlayState(catalog, 0)
const character = scoredCharacter(catalog.character, play.scoreChanges)
const mods = modifiersOf(character, play)

const rider = (spellId: string, level = 1, spellLevel = 1): ChosenRider => ({ spellId, name: spellId, level, spellLevel })
const halberd = weapon({ damage: { dice: '1d10', type: 'Slashing' } })
const bow = weapon({ melee: false, damage: { dice: '1d8', type: 'Piercing' } })
const input = (over: Partial<DamageInput> = {}): DamageInput => ({
  weapon: halberd,
  character,
  mods,
  crit: false,
  twoHanded: false,
  cleave: false,
  vsFiend: false,
  riders: [],
  ...over
})
const ids = (over: Partial<DamageInput>): string[] => damageGroups(input(over)).map((g) => g.id)
const count = (over: Partial<DamageInput>): number[] => damageGroups(input(over)).map((g) => g.count)

describe('damage', () => {
  it('knows every attack rider on the sheet', () => {
    for (const spell of catalog.spells.filter((s) => s.attackRider)) {
      expect(spell.id in RIDER_DICE || NO_DAMAGE_RIDERS.includes(spell.id), spell.id).toBe(true)
    }
  })

  it('scales a smite by slot and adds a die against Fiends and Undead', () => {
    const smite = [rider('spell:divine-smite', 2)]
    expect(count({ riders: smite })).toEqual([1, 3])
    expect(count({ riders: smite, vsFiend: true })).toEqual([1, 4])
    expect(count({ riders: [rider('spell:shining-smite', 2, 2)] })).toEqual([1, 2])
  })

  it('doubles dice on a critical hit, never the flat number', () => {
    const [plain] = damageGroups(input())
    const [crit] = damageGroups(input({ crit: true }))
    expect(crit).toMatchObject({ count: 2, flat: plain!.flat })
  })

  it('puts each rider only on the attacks that can carry it', () => {
    const all = [rider('spell:divine-smite'), rider('spell:hunters-mark'), rider('spell:divine-favor')]
    expect(ids({ riders: all })).toHaveLength(4)
    expect(ids({ riders: all, weapon: bow })).toEqual(['weapon', 'spell:hunters-mark', 'spell:divine-favor'])
    expect(ids({ riders: all, weapon: null })).toEqual(['weapon', 'spell:divine-smite', 'spell:hunters-mark'])
  })

  it('leaves the ability modifier off a Cleave hit', () => {
    expect(damageGroups(input({ cleave: true }))[0]!.flat).toBe(0)
  })

  it('totals by type and says what is still to roll', () => {
    const groups = damageGroups(input({ riders: [rider('spell:divine-smite')] }))
    const flat = groups[0]!.flat
    expect(totalDamage(groups, { weapon: [6], 'spell:divine-smite': null })).toMatchObject({ total: 6 + flat, missing: 2 })
    expect(totalDamage(groups, { weapon: [6], 'spell:divine-smite': [8, 1] }).byType).toEqual([
      { type: 'slashing', amount: 6 + flat },
      { type: 'radiant', amount: 9 }
    ])
  })

  it('takes the better of two weapon rolls only once the second is in', () => {
    expect(betterRoll([2], [9])).toEqual([9])
    expect(betterRoll([9], [2])).toEqual([9])
    expect(betterRoll([2], null)).toEqual([2])
  })

  it('offers a smite cast this turn once, not again for the next attack', () => {
    const cast = { t: 1, kind: 'cast', spellId: 'spell:divine-smite', via: 'slot', level: 1 } as const
    const after = { ...play, turn: { ...play.turn, castsSinceNewTurn: 1 }, log: [cast] }
    expect(damageSetup(after, catalog, 'melee', null).prior?.spellId).toBe('spell:divine-smite')
    expect(damageSetup(after, catalog, 'melee', 1).prior).toBeNull()
    expect(damageSetup(after, catalog, 'ranged', null).prior).toBeNull()
  })

  it('offers every non-smite rider as a toggle', () => {
    expect(TOGGLED_RIDERS).toEqual(['spell:hunters-mark', 'spell:divine-favor'])
    expect(catalog.traitById(SAVAGE_ATTACKER_TRAIT)).toBeDefined()
  })

  it('pays for the level of the dice unless the player picks', () => {
    const free = { kind: 'free', counterId: 'free-smite' } as const
    const costs = [free, { kind: 'slot', level: 1 }, { kind: 'slot', level: 2 }] as const
    expect(smitePayment(costs, 2, 1, null)).toEqual({ kind: 'slot', level: 2 })
    expect(smitePayment(costs, 1, 1, null)).toEqual({ kind: 'slot', level: 1 })
    expect(smitePayment(costs, 2, 1, free)).toEqual(free)
    expect(smitePayment([], 1, 1, null)).toBeNull()
  })

  it('puts the better Savage Attacker roll on the weapon only', () => {
    const groups = damageGroups(input({ riders: [rider('spell:divine-smite')] }))
    const texts = { 'weapon:10': ['2'], 'savage:10': ['9'], 'spell:divine-smite:8': ['1', '2'] }
    expect(facesByGroup(groups, texts, true)).toEqual({ weapon: [9], 'spell:divine-smite': [1, 2] })
    expect(facesByGroup(groups, texts, false).weapon).toEqual([2])
  })

  it('remembers a smite cast this turn, not one before a rest', () => {
    const cast = { t: 1, kind: 'cast', spellId: 'spell:divine-smite', via: 'slot', level: 2 } as const
    const turn = { ...play.turn, castsSinceNewTurn: 1 }
    expect(smiteThisTurn({ turn, log: [cast] })).toEqual({ spellId: 'spell:divine-smite', level: 2, t: 1 })
    expect(smiteThisTurn({ turn, log: [cast, { t: 2, kind: 'long-rest' }] })).toBeNull()
    expect(smiteThisTurn({ turn: play.turn, log: [cast] })).toBeNull()
  })
})
