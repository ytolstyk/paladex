import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bless } from '@/domain/testing'

const setTarget = vi.fn()
vi.mock('./session', () => ({ usePlayStore: { getState: () => ({ setTarget, play: { log: [{ kind: 'cast', spellId: 'spell:bless', t: 5 }] } }) } }))

const { castAndAskWho, saveNameDraft } = await import('./namePrompt')
const { useUiStore } = await import('./uiStore')

const spell = { ...bless, targets: ['ally' as const] }

beforeEach(() => {
  setTarget.mockReset()
  useUiStore.getState().openNamePrompt(spell.id, 1)
})

describe('the name prompt', () => {
  it('saves nothing for an untouched field, and clears the name for an emptied one', () => {
    saveNameDraft()
    expect(setTarget).not.toHaveBeenCalled()
    useUiStore.getState().setNameDraft('')
    saveNameDraft()
    expect(setTarget).toHaveBeenCalledWith(spell.id, 1, '')
  })

  it('saves what was typed before the next cast, then asks about that one', () => {
    useUiStore.getState().setNameDraft('Aria')
    const cast = vi.fn(() => true)
    expect(castAndAskWho(spell, cast)).toBe(true)
    expect(setTarget.mock.invocationCallOrder[0]!).toBeLessThan(cast.mock.invocationCallOrder[0]!)
    expect(useUiStore.getState().namePrompt).toEqual({ spellId: spell.id, at: 5, draft: null })
  })
})
