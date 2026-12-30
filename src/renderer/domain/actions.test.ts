import { describe, expect, it } from 'vitest'
import { emptyTurn, LOG_CAP } from '@shared/constants'
import { activateFeature, adjustSlot, castSpell, dropConcentration, setHp, setTempHp, startNewTurn, toggleFavorite, togglePrepared, toggleTurnStep } from './actions'
import { formatLog } from './log'
import { bless, cure, mistyStep, cappedPool, freshState, guidance, holdPerson, layOnHands, protection, smite, spell, testCatalog, vowOfEnmity } from './testing'

const catalog = testCatalog()
const state0 = freshState(catalog)

describe('castSpell: payment', () => {
  it('uses the free cast first, then slots (Divine Smite)', () => {
    const first = castSpell(state0, catalog, smite.id, undefined, 1)
    expect(first?.entry.via).toBe('free')
    expect(first?.state.counters['free-smite']).toBe(1)
    expect(first?.state.slotsUsed).toEqual({})

    const second = castSpell(first!.state, catalog, smite.id, undefined, 2)
    expect(second?.entry).toMatchObject({ via: 'slot', level: 1 })
    expect(second?.state.slotsUsed['1']).toBe(1)
  })

  it('honours a requested upcast level', () => {
    const result = castSpell(state0, catalog, bless.id, { kind: 'slot', level: 2 }, 1)
    expect(result?.state.slotsUsed).toEqual({ '2': 1 })
  })

  it('refuses a payment that is not available (never overspends a slot)', () => {
    const spent = { ...state0, slotsUsed: { '1': 4, '2': 2 } }
    expect(castSpell(spent, catalog, bless.id, undefined, 1)).toBeNull()
    expect(castSpell(spent, catalog, bless.id, { kind: 'slot', level: 1 }, 1)).toBeNull()
  })

  it('refuses an unknown spell', () => {
    expect(castSpell(state0, catalog, 'spell:nope', undefined, 1)).toBeNull()
  })

  it('cantrips cost nothing', () => {
    const result = castSpell(state0, catalog, guidance.id, undefined, 1)
    expect(result?.entry.via).toBe('none')
    expect(result?.state.slotsUsed).toEqual({})
  })

  it('item-granted spells spend a charge, never a slot', () => {
    const result = castSpell(state0, catalog, protection.id, undefined, 1)
    expect(result?.entry.via).toBe('charge')
    expect(result?.state.counters['ward']).toBe(1)
    expect(result?.state.slotsUsed).toEqual({})
  })

  it('an exhausted item has no payment left', () => {
    const empty = { ...state0, counters: { ...state0.counters, ward: 6 } }
    expect(castSpell(empty, catalog, protection.id, undefined, 1)).toBeNull()
  })
})

describe('castSpell: concentration and turn', () => {
  it('replacing a concentration spell reports which one ended', () => {
    const a = castSpell(state0, catalog, bless.id, undefined, 1)!
    expect(a.state.concentration).toBe(bless.id)
    expect(a.entry.endedSpellId).toBeUndefined()
    const b = castSpell(a.state, catalog, holdPerson.id, undefined, 2)!
    expect(b.state.concentration).toBe(holdPerson.id)
    expect(b.entry.endedSpellId).toBe(bless.id)
    expect(formatLog(b.entry, catalog.nameOf)).toContain('concentration on Bless ends')
  })

  it('a bonus-action spell marks the bonus action spent', () => {
    const result = castSpell(state0, catalog, smite.id, undefined, 1)!
    expect(result.state.turn.bonusActionSpent).toBe(true)
    expect(result.state.turn.castsSinceNewTurn).toBe(1)
    expect(result.undo).toEqual({ kind: 'cast' })
  })

  it('an action spell does not spend the bonus action', () => {
    const result = castSpell(state0, catalog, bless.id, undefined, 1)!
    expect(result.state.turn.bonusActionSpent).toBe(false)
    expect(result.state.turn.castsSinceNewTurn).toBe(1)
  })

  describe('2024: one spell slot per turn', () => {
    it('casting with a slot marks the turn, whatever the casting time', () => {
      expect(castSpell(state0, catalog, bless.id, undefined, 1)!.state.turn.slotSpellCast).toBe(true) // action
      const slotted = castSpell({ ...state0, counters: { 'free-smite': 1 } }, catalog, smite.id, undefined, 1)! // bonus, via slot
      expect(slotted.entry.via).toBe('slot')
      expect(slotted.state.turn.slotSpellCast).toBe(true)
    })

    it('a free cast, an item charge and a cantrip expend no slot, so they never mark the turn', () => {
      expect(castSpell(state0, catalog, smite.id, undefined, 1)!.state.turn.slotSpellCast).toBe(false) // free cast
      expect(castSpell(state0, catalog, protection.id, undefined, 1)!.state.turn.slotSpellCast).toBe(false) // charge
      expect(castSpell(state0, catalog, guidance.id, undefined, 1)!.state.turn.slotSpellCast).toBe(false) // cantrip
    })

    it('a second slotted spell is flagged but still allowed (a soft rule)', () => {
      const first = castSpell(state0, catalog, bless.id, undefined, 1)!
      expect(first.warnings).toBeUndefined()
      const second = castSpell(first.state, catalog, holdPerson.id, undefined, 2)!
      // Bless and Hold Person are both Actions, so it is a second action as well as a second slot.
      expect(second.warnings).toEqual(['second-slot-spell', 'second-action'])
      expect(second.state.slotsUsed).toEqual({ '1': 1, '2': 1 })
    })

    it('slotted casts after free casts and cantrips are not flagged', () => {
      const free = castSpell(state0, catalog, smite.id, undefined, 1)!
      expect(castSpell(free.state, catalog, bless.id, undefined, 2)!.warnings).toBeUndefined()
    })

    it('a new turn clears it', () => {
      const cast = castSpell(state0, catalog, bless.id, undefined, 1)!.state
      expect(startNewTurn(cast, catalog, 2, 6)!.state.turn.slotSpellCast).toBe(false)
    })
  })

  it('never mutates its input', () => {
    const snapshot = JSON.stringify(state0)
    castSpell(state0, catalog, smite.id, undefined, 1)
    castSpell(state0, catalog, bless.id, undefined, 1)
    expect(JSON.stringify(state0)).toBe(snapshot)
  })
})

describe('adjustSlot', () => {
  it('spends and restores one slot as a coalescable edit', () => {
    const spend = adjustSlot(state0, catalog, 1, 'spend', 1)!
    expect(spend.state.slotsUsed['1']).toBe(1)
    expect(spend.undo).toEqual({ kind: 'edit', key: 'slot:1' })
    const restore = adjustSlot(spend.state, catalog, 1, 'restore', 2)!
    expect(restore.state.slotsUsed['1']).toBe(0)
  })

  it('does nothing past either end or on a missing level', () => {
    expect(adjustSlot(state0, catalog, 1, 'restore', 1)).toBeNull()
    expect(adjustSlot({ ...state0, slotsUsed: { '2': 2 } }, catalog, 2, 'spend', 1)).toBeNull()
    expect(adjustSlot(state0, catalog, 5, 'spend', 1)).toBeNull()
  })

  it('restoring from an over-spent persisted value clamps to capacity', () => {
    const result = adjustSlot({ ...state0, slotsUsed: { '1': 9 } }, catalog, 1, 'restore', 1)!
    expect(result.state.slotsUsed['1']).toBe(4)
  })
})

describe('startNewTurn / dropConcentration', () => {
  it('new turn is a no-op when nothing happened this turn', () => {
    expect(startNewTurn(state0, catalog, 1, 6)).toBeNull()
  })

  it('new turn clears the turn flags', () => {
    const cast = castSpell(state0, catalog, smite.id, undefined, 1)!.state
    const next = startNewTurn(cast, catalog, 2, 6)!
    expect(next.state.turn).toEqual(emptyTurn())
    expect(next.undo).toEqual({ kind: 'turn' })
  })

  it('drops concentration only when concentrating', () => {
    expect(dropConcentration(state0, catalog, 1)).toBeNull()
    const conc = castSpell(state0, catalog, bless.id, undefined, 1)!.state
    const dropped = dropConcentration(conc, catalog, 2)!
    expect(dropped.state.concentration).toBeNull()
    expect(formatLog(dropped.entry, catalog.nameOf)).toBe('Dropped concentration on Bless')
  })
})

describe('log', () => {
  it('is capped at LOG_CAP, dropping the oldest', () => {
    let s = state0
    for (let i = 0; i < LOG_CAP + 25; i++) {
      const next = adjustSlot(s, catalog, 1, i % 2 === 0 ? 'spend' : 'restore', i)
      if (next) s = next.state
    }
    expect(s.log.length).toBeLessThanOrEqual(LOG_CAP)
  })
})

describe('toggleFavorite', () => {
  it('stars and unstars a spell, as an undoable toggle that logs both ways', () => {
    const on = toggleFavorite(state0, catalog, bless.id, 1)!
    expect(on.state.favorites).toEqual([bless.id])
    expect(on.undo).toEqual({ kind: 'toggle' })
    expect(formatLog(on.entry, catalog.nameOf)).toBe('Starred Bless')
    const off = toggleFavorite(on.state, catalog, bless.id, 2)!
    expect(off.state.favorites).toEqual([])
    expect(formatLog(off.entry, catalog.nameOf)).toBe('Unstarred Bless')
  })

  it('works for any spell, prepared or not, cantrips and always-prepared included, and keeps the order starred', () => {
    let state = state0
    for (const id of [guidance.id, smite.id, protection.id]) state = toggleFavorite(state, catalog, id, 1)!.state
    expect(state.favorites).toEqual([guidance.id, smite.id, protection.id])
  })

  it('refuses an unknown id and a feature id', () => {
    expect(toggleFavorite(state0, catalog, 'spell:nope', 1)).toBeNull()
    expect(toggleFavorite(state0, catalog, layOnHands.id, 1)).toBeNull()
  })
})

describe('togglePrepared', () => {
  it('chooses and un-chooses a spell, as an undoable toggle', () => {
    const base = { ...state0, prepared: [] as string[] }
    const on = togglePrepared(base, catalog, cure.id, 1)!
    expect(on.state.prepared).toEqual([cure.id])
    expect(on.undo).toEqual({ kind: 'toggle' })
    expect(formatLog(on.entry, catalog.nameOf)).toBe('Prepared Cure Wounds')
    const off = togglePrepared(on.state, catalog, cure.id, 2)!
    expect(off.state.prepared).toEqual([])
    expect(formatLog(off.entry, catalog.nameOf)).toBe('Unprepared Cure Wounds')
  })

  it('refuses cantrips, always-prepared spells and unknown ids', () => {
    for (const id of [guidance.id, smite.id, 'spell:nope']) {
      expect(togglePrepared(state0, catalog, id, 1)).toBeNull()
    }
  })

  it('a charge-castable spell works unprepared, and gains a slot option once prepared', () => {
    const base = { ...state0, prepared: [] as string[] }
    expect(castSpell(base, catalog, protection.id, { kind: 'slot', level: 1 }, 1)).toBeNull() // slot needs preparing
    expect(castSpell(base, catalog, protection.id, undefined, 1)?.entry.via).toBe('charge')
    const chosen = togglePrepared(base, catalog, protection.id, 2)!.state
    expect(castSpell(chosen, catalog, protection.id, { kind: 'slot', level: 1 }, 3)?.entry.via).toBe('slot')
  })

  it('an unprepared spell cannot be cast until it is chosen', () => {
    const base = { ...state0, prepared: [] as string[] }
    expect(castSpell(base, catalog, cure.id, undefined, 1)).toBeNull()
    const chosen = togglePrepared(base, catalog, cure.id, 2)!.state
    expect(castSpell(chosen, catalog, cure.id, undefined, 3)?.entry.via).toBe('slot')
  })
})

describe('one bonus action per turn (soft)', () => {
  it('a second bonus-action spell is flagged', () => {
    const first = castSpell(state0, catalog, smite.id, undefined, 1)!
    expect(first.warnings).toBeUndefined()
    expect(castSpell(first.state, catalog, mistyStep.id, undefined, 2)!.warnings).toContain('second-bonus-action')
  })

  it('a bonus-action feature after a bonus-action spell is flagged, and vice versa', () => {
    const spell = castSpell(state0, catalog, smite.id, undefined, 1)!.state
    expect(activateFeature(spell, catalog, layOnHands.id, 5, 2)!.warnings).toEqual(['second-bonus-action'])
    const feature = activateFeature(state0, catalog, layOnHands.id, 5, 1)!.state
    expect(castSpell(feature, catalog, smite.id, undefined, 2)!.warnings).toContain('second-bonus-action')
  })
})

describe('activateFeature', () => {
  it('spends an amount from a pool and marks the bonus action', () => {
    const result = activateFeature(state0, catalog, layOnHands.id, 7, 1)!
    expect(result.state.counters['lay-on-hands']).toBe(7)
    expect(result.state.turn.bonusActionSpent).toBe(true)
    expect(result.entry).toMatchObject({ kind: 'feature', featureId: layOnHands.id, amount: 7 })
    expect(formatLog(result.entry, catalog.nameOf)).toBe('Used Lay On Hands (7)')
  })

  it('clamps a pool amount to what is left', () => {
    const low = { ...state0, counters: { ...state0.counters, 'lay-on-hands': 22 } }
    expect(activateFeature(low, catalog, layOnHands.id, 99, 1)!.state.counters['lay-on-hands']).toBe(25)
    expect(activateFeature(low, catalog, layOnHands.id, 0, 1)!.state.counters['lay-on-hands']).toBe(23) // at least 1
  })

  it('respects a per-use cap on pool features', () => {
    expect(activateFeature(state0, catalog, cappedPool.id, 10, 1)).toBeNull() // not in this catalog
    const withCap = testCatalog(undefined, [cappedPool])
    const state = freshState(withCap)
    expect(activateFeature(state, withCap, cappedPool.id, 10, 1)!.state.counters['lay-on-hands']).toBe(3)
  })

  it('a uses-feature spends exactly one use and ignores the amount; it is not a bonus action when it is an action', () => {
    const result = activateFeature(state0, catalog, vowOfEnmity.id, 5, 1)!
    expect(result.state.counters['channel-divinity']).toBe(1)
    expect(result.state.turn.bonusActionSpent).toBe(false)
    expect(formatLog(result.entry, catalog.nameOf)).toBe('Used Vow of Enmity')
  })

  it('refuses when nothing is left, or for an unknown feature, or a non-finite amount', () => {
    const empty = { ...state0, counters: { ...state0.counters, 'channel-divinity': 2, 'lay-on-hands': 25 } }
    expect(activateFeature(empty, catalog, vowOfEnmity.id, 1, 1)).toBeNull()
    expect(activateFeature(empty, catalog, layOnHands.id, 5, 1)).toBeNull()
    expect(activateFeature(state0, catalog, 'feature:nope', 1, 1)).toBeNull()
    expect(activateFeature(state0, catalog, layOnHands.id, Number.NaN, 1)).toBeNull()
  })

  it('a feature does not count as a spell cast or spend a slot', () => {
    const result = activateFeature(state0, catalog, layOnHands.id, 5, 1)!
    expect(result.state.turn.slotSpellCast).toBe(false)
    expect(result.state.turn.castsSinceNewTurn).toBe(0)
    expect(result.state.slotsUsed).toEqual({})
  })
})

describe('the action and the reaction', () => {
  const reactionSpell = spell({ id: 'spell:shield', name: 'Shield', level: 1, castTime: 'reaction' })
  const rider = { ...vowOfEnmity, attackRider: true }
  const cat = testCatalog([bless, smite, reactionSpell], [layOnHands, rider])
  const fresh = freshState(cat)

  it('casting an action spell marks the action; a second one is flagged but allowed', () => {
    const first = castSpell(fresh, cat, bless.id, undefined, 1)!
    expect(first.state.turn.actionSpent).toBe(true)
    const again = castSpell(first.state, cat, bless.id, undefined, 2)!
    expect(again.warnings).toContain('second-action')
  })

  it('a bonus action spell does not mark the action', () => {
    expect(castSpell(fresh, cat, smite.id, undefined, 1)!.state.turn.actionSpent).toBe(false)
  })

  it('a rider (Vow of Enmity) marks the action but never warns about it, even after the action was marked by hand', () => {
    const marked = toggleTurnStep(fresh, 'action', 1).state
    const used = activateFeature(marked, cat, rider.id, 1, 2)!
    expect(used.warnings).toBeUndefined()
    expect(used.state.turn.actionSpent).toBe(true)
  })

  it('a reaction spell marks the reaction, not your turn: no slot flag, no cast count', () => {
    const cast = castSpell(fresh, cat, reactionSpell.id, undefined, 1)!
    expect(cast.state.turn).toMatchObject({ reactionSpent: true, slotSpellCast: false, castsSinceNewTurn: 0 })
    expect(cast.state.slotsUsed).toEqual({ '1': 1 }) // the slot is still spent
    const own = castSpell(cast.state, cat, bless.id, undefined, 2)!
    expect(own.warnings).toBeUndefined() // not a second slot spell: the reaction was another turn's
  })

  it('a second reaction is flagged', () => {
    const first = castSpell(fresh, cat, reactionSpell.id, undefined, 1)!
    expect(castSpell(first.state, cat, reactionSpell.id, undefined, 2)!.warnings).toContain('second-reaction')
  })
})

describe('toggleTurnStep', () => {
  it('marks a step used and clears it again, logging both ways', () => {
    const on = toggleTurnStep(state0, 'reaction', 1)
    expect(on.state.turn.reactionSpent).toBe(true)
    expect(formatLog(on.entry)).toBe('Reaction used')
    const off = toggleTurnStep(on.state, 'reaction', 2)
    expect(off.state.turn.reactionSpent).toBe(false)
    expect(formatLog(off.entry)).toBe('Reaction ready')
  })

  it.each([
    ['action', 'actionSpent'],
    ['move', 'moved'],
    ['bonus', 'bonusActionSpent'],
    ['reaction', 'reactionSpent']
  ] as const)('%s sets %s and nothing else', (step, flag) => {
    const turn = toggleTurnStep(state0, step, 1).state.turn
    expect(turn).toEqual({ ...emptyTurn(), [flag]: true })
  })

  it('is one undo step for a run of taps on a step, and its own step for another', () => {
    expect(toggleTurnStep(state0, 'move', 1).undo).toEqual({ kind: 'edit', key: 'turn-step:move' })
    expect(toggleTurnStep(state0, 'action', 1).undo).toEqual({ kind: 'edit', key: 'turn-step:action' })
  })

  it('new turn clears every step, and is no longer a no-op when only a step was marked', () => {
    const marked = toggleTurnStep(toggleTurnStep(state0, 'move', 1).state, 'reaction', 2).state
    const next = startNewTurn(marked, catalog, 3, 6)
    expect(next).not.toBeNull()
    expect(next!.state.turn).toEqual(emptyTurn())
  })

  it('does not touch slots, counters or concentration', () => {
    const next = toggleTurnStep(state0, 'bonus', 1).state
    expect({ ...next, turn: state0.turn, log: state0.log }).toEqual(state0)
  })
})

describe('the log of turn steps', () => {
  const steps = (state: typeof state0) => state.log.filter((e) => e.kind === 'turn-step')

  it('a mis-tap and its correction leave no entry, and no real action is pushed out for them', () => {
    const on = toggleTurnStep(state0, 'move', 1000).state
    expect(steps(on)).toHaveLength(1)
    const off = toggleTurnStep(on, 'move', 1500).state
    expect(steps(off)).toHaveLength(0)
    expect(off.log).toEqual(state0.log)
  })

  it('different steps each keep their entry, and a step tapped much later is a new entry', () => {
    const a = toggleTurnStep(state0, 'move', 1000).state
    const b = toggleTurnStep(a, 'reaction', 1200).state
    expect(steps(b).map((e) => e.step)).toEqual(['move', 'reaction'])
    const later = toggleTurnStep(b, 'reaction', 1200 + 60_000).state
    expect(steps(later).map((e) => [e.step, e.on])).toEqual([['move', true], ['reaction', true], ['reaction', false]])
  })
})

describe('setHp', () => {
  const max = state0.vitals.hpMax
  const withHp = (hp: number, tempHp = 0) => ({ ...state0, vitals: { ...state0.vitals, hp, tempHp } })

  it('sets the number exactly, logs the change and does nothing at the same number', () => {
    const down = setHp(state0, catalog, 20, 1)!
    expect(down.state.vitals.hp).toBe(20)
    expect(down.entry).toMatchObject({ kind: 'hp', amount: 20 - max })
    expect(down.undo).toEqual({ kind: 'edit', key: 'hp' })
    expect(setHp(down.state, catalog, 20, 2)).toBeNull()
    expect(setHp(state0, catalog, max, 1)).toBeNull()
  })

  it('holds the number to 0 and the maximum, and refuses junk', () => {
    expect(setHp(state0, catalog, -5, 1)!.state.vitals.hp).toBe(0)
    expect(setHp(withHp(3), catalog, max + 40, 1)!.state.vitals.hp).toBe(max)
    expect(setHp(state0, catalog, 1.5, 1)).toBeNull()
    expect(setHp(state0, catalog, Number.NaN, 1)).toBeNull()
  })

  it('temporary hit points replace, never add, and 0 ends them', () => {
    const granted = setTempHp(withHp(30, 8), 5, 1)!
    expect(granted.state.vitals).toMatchObject({ hp: 30, tempHp: 5 })
    expect(granted.entry).toMatchObject({ kind: 'temp-hp', amount: 5 })
    expect(setTempHp(granted.state, 5, 2)).toBeNull()
    expect(setTempHp(granted.state, 0, 2)!.state.vitals.tempHp).toBe(0)
    expect(setTempHp(state0, Number.NaN, 1)).toBeNull()
  })

  it('lowering it leaves temporary hit points alone and gives no concentration save', () => {
    const result = setHp(withHp(30, 8), catalog, 12, 1)!
    expect(result.state.vitals).toMatchObject({ hp: 12, tempHp: 8 })
    expect(result.toast).toBeUndefined()
  })

  it('setting 0 ends concentration and a number above 0 clears the death saves', () => {
    const conc = castSpell(state0, catalog, bless.id, undefined, 1)!.state
    const down = setHp(conc, catalog, 0, 2)!
    expect(down.state.concentration).toBeNull()
    expect(down.toast).toContain('concentration on Bless ends')
    const up = setHp({ ...down.state, deathSaves: { successes: 1, failures: 2 } }, catalog, 5, 3)!
    expect(up.state.deathSaves).toEqual({ successes: 0, failures: 0 })
  })
})
