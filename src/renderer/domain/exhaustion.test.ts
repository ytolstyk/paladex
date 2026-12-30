import { OTHER_CONCENTRATION } from '@shared/constants'
import { parsePlayState } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { adjustHp, markConcentration, takeRest } from './actions'
import { d20Modifier, exhaustionEffect } from './exhaustion'
import { reconcile } from './hydrate'
import { formatLog } from './log'
import { setExhaustion } from './tableActions'
import { bless, freshState, holdPerson, smite, testCatalog } from './testing'

const catalog = testCatalog()

describe('exhaustion', () => {
  it('words the 2024 penalty, and death at 6', () => {
    expect(exhaustionEffect(0)).toBe('')
    expect(exhaustionEffect(2)).toBe('-4 to every d20 roll, Speed -10 ft')
    expect(exhaustionEffect(6)).toBe('Level 6: you die')
  })

  it('comes off a roll the app makes or asks for', () => {
    expect(d20Modifier(2, 0)).toBe(2)
    expect(d20Modifier(2, 2)).toBe(-2)
    const held = { ...freshState(catalog), concentration: bless.id }
    const saveText = (exhaustion: number): string => adjustHp({ ...held, exhaustion }, catalog, -4, 1)?.toast ?? ''
    const bonus = (text: string): number => Number(/\(([+-]\d+)\)/.exec(text)?.[1])
    expect(bonus(saveText(2))).toBe(bonus(saveText(0)) - 4)
  })

  it('moves by levels and stays between 0 and 6', () => {
    const fresh = freshState(catalog)
    expect(setExhaustion(fresh, catalog, -1, 1)).toBeNull()
    expect(setExhaustion(fresh, catalog, 2, 1)?.state.exhaustion).toBe(2)
    expect(setExhaustion(fresh, catalog, 9, 1)?.state.exhaustion).toBe(6)
  })

  it('ends concentration at level 6', () => {
    const held = { ...freshState(catalog), concentration: bless.id }
    expect(setExhaustion(held, catalog, 5, 1)?.state.concentration).toBe(bless.id)
    const dead = setExhaustion(held, catalog, 6, 1)
    expect(dead?.state.concentration).toBeNull()
    expect(dead?.entry.endedSpellId).toBe(bless.id)
  })

  it('loses one level on a long rest and none on a short one', () => {
    const tired = { ...freshState(catalog), exhaustion: 3 }
    expect(takeRest(tired, catalog, 'short', 1).state.exhaustion).toBe(3)
    const rested = takeRest(tired, catalog, 'long', 1)
    expect(rested.state.exhaustion).toBe(2)
    expect(rested.toast).toContain('Exhaustion down to 2')
  })

  it('reads an older or damaged save as none', () => {
    const { exhaustion: _, ...older } = freshState(catalog)
    for (const raw of [older, { ...older, exhaustion: 40 }]) {
      const parsed = parsePlayState(raw)
      expect(parsed.ok && parsed.state.exhaustion).toBe(0)
    }
  })
})

describe('marking concentration by hand', () => {
  it('sets it without paying or using the turn, and starts the timer', () => {
    const fresh = freshState(catalog)
    const result = markConcentration(fresh, catalog, bless.id, 1)
    expect(result?.state.concentration).toBe(bless.id)
    expect(result?.state.slotsUsed).toEqual(fresh.slotsUsed)
    expect(result?.state.turn).toEqual(fresh.turn)
    expect(result?.state.timers.map((t) => t.spellId)).toEqual([bless.id])
  })

  it('ends what was held before, with its timer', () => {
    const first = markConcentration(freshState(catalog), catalog, bless.id, 1)!.state
    const second = markConcentration(first, catalog, holdPerson.id, 2)!
    expect(second.entry.endedSpellId).toBe(bless.id)
    expect(second.state.timers.map((t) => t.spellId)).toEqual([holdPerson.id])
  })

  it('takes something the spell list does not name, and keeps it through a load', () => {
    const result = markConcentration(freshState(catalog), catalog, OTHER_CONCENTRATION, 1)!
    expect(formatLog(result.entry, catalog.nameOf)).toBe('Concentrating on another effect')
    expect(reconcile(result.state, catalog).state.concentration).toBe(OTHER_CONCENTRATION)
  })

  it('refuses a spell without concentration, and what is already held', () => {
    expect(markConcentration(freshState(catalog), catalog, smite.id, 1)).toBeNull()
    expect(markConcentration({ ...freshState(catalog), concentration: bless.id }, catalog, bless.id, 1)).toBeNull()
  })
})
