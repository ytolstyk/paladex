import { isBuffMod, MAX_BUFF_MODS, MAX_BUFFS, SCORE_LABEL_MAX, SCORE_UNTIL_MAX, type Buff } from '@shared/constants'
import type { LogEntry, PlayState } from '@shared/schema'
import { appendLog, healHp, type ActionResult } from './actions'
import { presetById } from './buffs'
import type { Catalog } from './catalog'
import { deathStatus, settleDeathSaves } from './deathSaves'
import { buffEntry } from './buffState'
import { settleVitals } from './scoreState'

/** Putting an effect on the character and taking it off. Same contract as `actions.ts`: pure, null when there is nothing to do. */

/** "Armor class 16 → 18. Maximum hit points 52 → 57", or empty when neither moved. */
export function vitalsChangeText(before: PlayState['vitals'], after: PlayState['vitals']): string {
  return [
    before.ac === after.ac ? '' : `AC ${before.ac} → ${after.ac}`,
    before.hpMax === after.hpMax ? '' : `Maximum hit points ${before.hpMax} → ${after.hpMax}`
  ]
    .filter(Boolean)
    .join('. ')
}

/** Why an effect cannot go on, in words the form can show. Null when it can. */
export function buffProblem(state: PlayState, catalog: Catalog, buff: Buff): string | null {
  if (state.buffs.some((b) => b.id === buff.id)) return 'That effect is already there.'
  if (state.buffs.length >= MAX_BUFFS) return `No more than ${MAX_BUFFS} effects at once: end one first.`
  if (buff.label === '' && buff.mods.length === 0) return 'Give it a name or a change.'
  if (buff.mods.length > MAX_BUFF_MODS || !buff.mods.every(isBuffMod)) return 'An amount is out of range.'
  const preset = presetById(buff.preset)
  if (preset && state.buffs.some((b) => b.preset === preset.id)) return `${preset.name} is already on you: the same spell does not add up.`
  if (preset?.raisesHp && deathStatus(state.vitals.hp, state.deathSaves) === 'dead') return `${preset.name} does nothing for the dead.`
  return weaponProblem(catalog, buff) ?? castingProblem(state, buff)
}

function weaponProblem(catalog: Catalog, buff: Buff): string | null {
  const preset = presetById(buff.preset)
  if (buff.weaponId === null) return preset?.needsWeapon ? 'Choose a weapon.' : null
  const weapon = catalog.character.weapons.find((w) => w.id === buff.weaponId)
  if (!weapon) return 'That weapon is not on the sheet.'
  return preset?.needsWeapon && weapon.magic ? `${preset.name} only takes a nonmagical weapon.` : null
}

/** One that follows the player's own casting needs that casting to be running (so a replay without the cast drops it). */
function castingProblem(state: PlayState, buff: Buff): string | null {
  if (buff.spellId === null) return null
  const running = presetById(buff.preset)?.spellId === buff.spellId && state.timers.some((t) => t.spellId === buff.spellId)
  return running ? null : 'That casting is over.'
}

export function addBuff(state: PlayState, catalog: Catalog, effect: Buff, now: number): ActionResult | null {
  // Held to the schema's limits here, so a long name can never make the main process refuse the save.
  const buff: Buff = { ...effect, label: effect.label.trim().slice(0, SCORE_LABEL_MAX), until: effect.until.trim().slice(0, SCORE_UNTIL_MAX) }
  if (buffProblem(state, catalog, buff)) return null
  const raise = presetById(buff.preset)?.raisesHp ? (buff.mods.find((m) => m.stat === 'hpMax')?.value ?? 0) : 0

  let next = settleVitals({ ...state, buffs: [...state.buffs, buff] }, catalog.character)
  const notes: string[] = []
  // After the maximum has gone up, or healing would stop at the old one.
  const healed = raise > 0 ? healHp(next, raise) : null
  if (healed) {
    next = settleDeathSaves({ ...next, vitals: healed.vitals })
    notes.push(...healed.notes)
  }
  const toast = [vitalsChangeText(state.vitals, next.vitals), ...notes].filter(Boolean).join('. ')
  const entry = buffEntry(buff, true, now)
  return { state: appendLog(next, entry), undo: { kind: 'toggle' }, entry, ...(toast ? { toast } : {}) }
}

export function endBuff(state: PlayState, catalog: Catalog, id: string, now: number): ActionResult | null {
  const buff = state.buffs.find((b) => b.id === id)
  if (!buff) return null
  const next = settleVitals({ ...state, buffs: state.buffs.filter((b) => b.id !== id) }, catalog.character)
  const toast = vitalsChangeText(state.vitals, next.vitals)
  const entry = buffEntry(buff, false, now)
  return { state: appendLog(next, entry), undo: { kind: 'toggle' }, entry, ...(toast ? { toast } : {}) }
}
