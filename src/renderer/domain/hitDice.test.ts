import { describe, expect, it } from 'vitest'
import { adjustHp, takeRest } from './actions'
import { fillDice, parseDice, parseDie } from './diceEntry'
import { hitDiceHealing, HIT_DICE_COUNTER } from './hitDice'
import { seed } from '@/data/character'
import { createCatalog } from './catalog'
import { abilityMod } from './derived'
import { seedPlayState } from './hydrate'
import { scoredCharacter } from './scores'

const catalog = createCatalog(seed)
const fresh = seedPlayState(catalog, 0)
const hurt = adjustHp(fresh, catalog, -30, 1)!.state
const con = abilityMod(scoredCharacter(catalog.character, hurt.scoreChanges).abilities.con)

describe('dice entry', () => {
  it('takes only a face of the die', () => {
    expect(parseDie('10', 10)).toBe(10)
    for (const bad of ['', '0', '11', '2.5', '-1', 'x']) expect(parseDie(bad, 10)).toBeNull()
  })

  it('is incomplete until every field is good, and rolling keeps what was typed', () => {
    expect(parseDice(['4'], 2, 6)).toBeNull()
    expect(parseDice(['4', '6', 'junk'], 2, 6)).toEqual([4, 6])
    expect(fillDice(['3', ''], 2, 6, () => 0.99)).toEqual(['3', '6'])
  })
})

describe('Hit Dice on a short rest', () => {
  it('adds Constitution to each die, never less than 1 a die', () => {
    expect(hitDiceHealing([7, 2], 4)).toBe(17)
    expect(hitDiceHealing([1, 1], -3)).toBe(2)
  })

  it('spends the dice and heals in one result', () => {
    const { state, entry } = takeRest(hurt, catalog, 'short', 2, [7, 2])
    expect(state.vitals.hp).toBe(hurt.vitals.hp + 9 + 2 * con)
    expect(state.counters[HIT_DICE_COUNTER]).toBe(2)
    expect(entry).toMatchObject({ kind: 'short-rest', amount: 9 + 2 * con })
  })

  it('stops at maximum hit points', () => {
    const scratched = adjustHp(fresh, catalog, -3, 1)!.state
    expect(takeRest(scratched, catalog, 'short', 2, [10]).state.vitals.hp).toBe(scratched.vitals.hpMax)
  })

  it('ignores rolls there are no dice for, and still rests', () => {
    const oneLeft = { ...hurt, counters: { ...hurt.counters, [HIT_DICE_COUNTER]: 5 } }
    const { state, toast } = takeRest(oneLeft, catalog, 'short', 2, [5, 5])
    expect(state.vitals.hp).toBe(hurt.vitals.hp + 5 + con)
    expect(toast).toContain('1 Hit Die roll not used')
  })

  it('revives from 0, but not the dead', () => {
    const down = { ...fresh, vitals: { ...fresh.vitals, hp: 0 } }
    expect(takeRest(down, catalog, 'short', 2, [5]).state.vitals.hp).toBe(5 + con)
    const dead = { ...down, deathSaves: { successes: 0, failures: 3 } }
    expect(takeRest(dead, catalog, 'short', 2, [5]).state.vitals.hp).toBe(0)
  })

  it('a long rest takes no rolls and gives every die back', () => {
    const spent = { ...hurt, counters: { ...hurt.counters, [HIT_DICE_COUNTER]: 5 } }
    expect(takeRest(spent, catalog, 'long', 2, [5]).state.counters[HIT_DICE_COUNTER]).toBe(0)
  })
})
