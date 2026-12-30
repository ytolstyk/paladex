import type { LogEntry, PlayState } from '@shared/schema'
import type { Catalog } from './catalog'
import { endsAtRest, type RestKind } from './rests'
import { settleVitals } from './scoreState'

type Buff = PlayState['buffs'][number]

export const buffEntry = (buff: Pick<Buff, 'label'>, on: boolean, now: number): LogEntry => ({ t: now, kind: 'buff', on, label: buff.label })

/**
 * The one place an effect the player cast ends by itself: it lasts only while that spell's timer does, and everything that ends a
 * spell (concentration lost, expiry, End timer, a rest) already takes its timer. `settleTimers` finishes with this, so no writer
 * has to remember it, and AC and maximum hit points are settled with it.
 */
export function settleBuffs(state: PlayState, catalog: Catalog): PlayState {
  const running = new Set(state.timers.map((t) => t.spellId))
  const buffs = state.buffs.filter((b) => b.spellId === null || running.has(b.spellId))
  return settleVitals(buffs.length === state.buffs.length ? state : { ...state, buffs }, catalog.character)
}

/**
 * The spell is being cast again. Recasting a concentration spell ends the old one, so its effect goes. Any other spell's old effect
 * carries on (cast again on an ally, say) but its timer now belongs to the new casting: it is cut loose, to end with a long rest.
 */
export function releaseOnRecast(buffs: PlayState['buffs'], spellId: string, concentration: boolean): PlayState['buffs'] {
  if (!buffs.some((b) => b.spellId === spellId)) return buffs
  if (concentration) return buffs.filter((b) => b.spellId !== spellId)
  return buffs.map((b): Buff => (b.spellId === spellId ? { ...b, spellId: null, endsOn: 'long' } : b))
}

/** Which effects a rest ends by itself. The same array when none do. */
export function expireBuffs(buffs: PlayState['buffs'], rest: RestKind): { buffs: PlayState['buffs']; expired: Buff[] } {
  const ends = (b: Buff): boolean => endsAtRest(b.endsOn, rest)
  const expired = buffs.filter(ends)
  return { buffs: expired.length > 0 ? buffs.filter((b) => !ends(b)) : buffs, expired }
}

/** Drop what a damaged or re-imported sheet leaves behind: a repeated id or preset, or an effect on a weapon no longer carried. */
export function cleanBuffs(buffs: PlayState['buffs'], catalog: Catalog): PlayState['buffs'] {
  const weapons = new Set(catalog.character.weapons.map((w) => w.id))
  return buffs.filter(
    (b, i, all) =>
      (b.weaponId === null || weapons.has(b.weaponId)) && all.findIndex((o) => o.id === b.id || (b.preset !== null && o.preset === b.preset)) === i
  )
}
