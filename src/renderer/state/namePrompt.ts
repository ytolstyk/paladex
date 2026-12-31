import { affectsOthers, lastCast } from '@/domain/targets'
import type { Spell } from '@shared/types'
import { usePlayStore } from './session'
import { useUiStore } from './uiStore'

/** The link between a cast and the "Who got it?" prompt: the prompt is view state, the name it saves is play state. */

/** Save what has been typed in the prompt and not yet saved. An emptied field clears the name; an untouched one (null) does nothing. */
export function saveNameDraft(): void {
  const { namePrompt, setNameDraft } = useUiStore.getState()
  if (!namePrompt || namePrompt.draft === null) return
  usePlayStore.getState().setTarget(namePrompt.spellId, namePrompt.at, namePrompt.draft)
  setNameDraft(null)
}

/** Offer to name who the cast just made is on. Nothing for a spell that only touches the caster. */
export function offerName(spell: Spell): void {
  if (!affectsOthers(spell)) return
  const cast = lastCast(usePlayStore.getState().play?.log ?? [], spell.id)
  if (cast) useUiStore.getState().openNamePrompt(spell.id, cast.t)
}

/**
 * Every cast goes through here, for the order: a name still being typed for the last cast is saved first, so this cast's toast and
 * Undo stay the newest; then it casts, then asks. False when the cast was refused.
 */
export function castAndAskWho(spell: Spell, cast: () => boolean): boolean {
  saveNameDraft()
  if (!cast()) return false
  offerName(spell)
  return true
}
