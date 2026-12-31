import { describe, expect, it } from 'vitest'
import { PlayStateSchema } from '@shared/schema'
import { seed } from '@/data/character'
import { createCatalog } from './catalog'
import { adjustHp } from './actions'
import { addItem, adjustItemCount, consumeItem, editItem, healingFormula, POTION_PRESETS } from './healingItems'
import { seedPlayState } from './hydrate'
import { replay } from './replay'
import type { Call } from './steps'
import { runSession } from './testing'

const catalog = createCatalog(seed)
const at = (calls: Call[]) => calls.map((call, i) => ({ call, t: (i + 1) * 10_000 }))
const fresh = seedPlayState(catalog, 0)
const potion = { id: 'p', count: 3, ...POTION_PRESETS[0]! }
const stocked = addItem(fresh, potion, 1)!.state
const hurt = adjustHp(stocked, catalog, -20, 2)!.state
const drink = { id: 'p', by: 'self', faces: [3, 4], fromStock: true } as const
const use = (state = hurt, patch: object = {}) => consumeItem(state, { ...drink, faces: [3, 4], ...patch }, 3)

describe('healing items', () => {
  it('words the dice', () => {
    expect(healingFormula(potion)).toBe('2d4+2')
    expect(healingFormula({ dice: 0, sides: 4, bonus: 5 })).toBe('5')
  })

  it('heals, spends one and takes the bonus action', () => {
    const { state } = use()!
    expect(state.vitals.hp).toBe(hurt.vitals.hp + 9)
    expect(state.healingItems[0]!.count).toBe(2)
    expect(state.turn.bonusActionSpent).toBe(true)
  })

  it('heals without marking my turn when someone gives it to me, and can leave my stock alone', () => {
    const { state } = use(hurt, { by: 'given', fromStock: false })!
    expect(state.vitals.hp).toBe(hurt.vitals.hp + 9)
    expect(state.healingItems[0]!.count).toBe(3)
    expect(state.turn.bonusActionSpent).toBe(false)
  })

  it('spends one on an ally without healing me, with or without dice', () => {
    for (const faces of [[], [1, 1]]) {
      const { state } = use(hurt, { by: 'ally', faces })!
      expect(state.vitals.hp).toBe(hurt.vitals.hp)
      expect(state.healingItems[0]!.count).toBe(2)
    }
  })

  it('is still drunk at full health', () => {
    expect(use(stocked)!.state.healingItems[0]!.count).toBe(2)
  })

  it('refuses wrong dice, an empty stock and the dead', () => {
    expect(use(hurt, { faces: [5, 1] })).toBeNull()
    expect(use(hurt, { faces: [1] })).toBeNull()
    expect(use({ ...hurt, healingItems: [{ ...potion, count: 0 }] })).toBeNull()
    expect(use({ ...hurt, vitals: { ...hurt.vitals, hp: 0 }, deathSaves: { successes: 0, failures: 3 } })).toBeNull()
  })

  it('never changes the count by editing', () => {
    const edited = editItem(use()!.state, 'p', { name: 'Ointment', dice: 1, sides: 6, bonus: 0, action: 'action' }, 4)!
    expect(edited.state.healingItems[0]).toMatchObject({ name: 'Ointment', count: 2 })
  })

  it('gives a use back when it is removed from the history, even after an edit', () => {
    const { stack } = runSession(
      catalog,
      at([{ type: 'itemAdd', item: potion }, { type: 'itemUse', ...drink, faces: [3, 4] }, { type: 'itemEdit', id: 'p', spec: { ...POTION_PRESETS[0]!, name: 'Red' } }])
    )
    const useStep = stack.flatMap((e) => e.steps).find((s) => s.call.type === 'itemUse')!
    expect(replay(stack, catalog, { kind: 'remove', stepId: useStep.id })?.state.healingItems[0]).toMatchObject({ name: 'Red', count: 3 })
    const added = stack[0]!.steps[0]!
    expect(replay(stack, catalog, { kind: 'remove', stepId: added.id })?.state.healingItems).toEqual([])
  })

  it('logs a count change of one item without writing over another', () => {
    const two = addItem(stocked, { ...potion, id: 'q', name: 'Salve' }, 2)!.state
    const first = adjustItemCount(two, 'p', 1, 100)!.state
    const second = adjustItemCount(first, 'q', 1, 101)!.state
    expect(second.log.slice(-2).map((e) => e.label)).toEqual([potion.name, 'Salve'])
  })

  it('reads a save item by item, and one from before them', () => {
    const { healingItems: _dropped, ...old } = fresh
    expect(PlayStateSchema.parse(old).healingItems).toEqual([])
    const damaged = { ...stocked, healingItems: [potion, { ...potion, id: 'q', sides: 7 }, 'junk'] }
    expect(PlayStateSchema.parse(damaged).healingItems).toEqual([potion])
  })
})
