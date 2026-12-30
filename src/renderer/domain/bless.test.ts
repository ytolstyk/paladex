import { describe, expect, it } from 'vitest'
import { PlayStateSchema } from '@shared/schema'
import { takeRest } from './actions'
import { formatLog } from './log'
import { runCall } from './steps'
import { setBlessDie, setBlessHeld } from './tableActions'
import { freshState, testCatalog } from './testing'

const catalog = testCatalog()
const state0 = freshState(catalog)
const blessed = setBlessHeld(state0, true, 1)!.state

describe('Bless', () => {
  it('starts off the character, with a d4', () => {
    expect(state0.bless).toEqual({ held: false, die: 4 })
  })

  it('is received and ended, and refuses a no-op', () => {
    const on = setBlessHeld(state0, true, 1)!
    expect(formatLog(on.entry, catalog.nameOf)).toBe('Blessed (d4)')
    expect(setBlessHeld(on.state, true, 2)).toBeNull()
    expect(setBlessHeld(on.state, false, 2)!.state.bless.held).toBe(false)
    expect(setBlessHeld(state0, false, 1)).toBeNull()
  })

  it('takes only the known die sizes', () => {
    expect(setBlessDie(state0, 6, 1)!.state.bless.die).toBe(6)
    expect(setBlessDie(state0, 4, 1)).toBeNull()
    expect(setBlessDie(state0, 12, 1)).toBeNull()
  })

  it('ends on either rest, and the toast says so', () => {
    for (const rest of ['short', 'long'] as const) {
      const result = takeRest(blessed, catalog, rest, 2)
      expect(result.state.bless.held).toBe(false)
      expect(result.toast).toContain('Bless has ended')
    }
  })

  it('loads from a save without it, and survives a damaged value', () => {
    const { bless: _gone, ...older } = state0
    expect(PlayStateSchema.parse(older).bless).toEqual({ held: false, die: 4 })
    expect(PlayStateSchema.parse({ ...state0, bless: { held: true, die: 7 } }).bless).toEqual({ held: true, die: 4 })
    expect(PlayStateSchema.parse({ ...state0, bless: 'junk' }).bless).toEqual({ held: false, die: 4 })
  })

  it('reminds about the die when the character’s own concentration on Bless ends', () => {
    const state = { ...blessed, concentration: 'spell:bless' }
    const dropped = runCall(state, catalog, { type: 'dropConcentration', spellId: 'spell:bless' }, 2)!
    expect(dropped.notes?.join(' ')).toContain('end your Bless die')
    expect(dropped.state.bless.held).toBe(true)
    // Someone else's Bless: nothing to say.
    const other = { ...blessed, concentration: 'other' }
    expect(runCall(other, catalog, { type: 'dropConcentration', spellId: 'other' }, 2)!.notes).toBeUndefined()
  })
})

describe('Bless reminder alongside a cast', () => {
  it('adds a note and leaves the cast its own message', () => {
    const state = { ...blessed, concentration: 'spell:bless' }
    const result = runCall(state, catalog, { type: 'concentrate', spellId: 'other' }, 2)!
    expect(result.notes?.join(' ')).toContain('end your Bless die')
    expect(result.toast ?? '').not.toContain('end your Bless die')
  })
})
