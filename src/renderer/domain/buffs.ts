// Relative: kept loadable without the Vite aliases, like the other rule files.
import { ABILITY_NAMES, ABILITIES, type Buff, type BuffMod, type BuffPresetId, type BuffStat, type ScoreEffectRest } from '../../shared/constants'
import type { PlayState } from '@shared/schema'
import { signed } from './derived'

/** The words for effects, and the spells whose effect on the character is known. */

export const BUFF_STAT_LABEL: Record<BuffStat, string> = {
  ac: 'AC',
  saves: 'All saves',
  ...(Object.fromEntries(ABILITIES.map((id) => [`save-${id}`, `${ABILITY_NAMES[id]} saves`])) as Record<`save-${(typeof ABILITIES)[number]}`, string>),
  attack: 'Weapon attacks',
  damage: 'Weapon damage',
  spellAttack: 'Spell attack',
  spellDc: 'Spell save DC',
  speed: 'Speed (ft)',
  hpMax: 'Maximum hit points'
}

export interface BuffPreset {
  id: BuffPresetId
  spellId: string
  name: string
  mods: BuffMod[]
  /** The caster can be the one it lands on, so casting it is worth asking "is it on you?". */
  selfCastable: boolean
  /** The rest that ends one someone else cast (it has no timer of ours to follow). */
  endsOn: ScoreEffectRest
  needsWeapon?: true
  /** Positive maximum hit points also raise the current ones (Aid). */
  raisesHp?: true
  /** A hint for the form. */
  note?: string
  /** What the numbers leave out, shown for as long as it is on you. */
  reminder?: string
}

export const BUFF_PRESETS: readonly BuffPreset[] = [
  { id: 'shield-of-faith', spellId: 'spell:shield-of-faith', name: 'Shield of Faith', mods: [{ stat: 'ac', value: 2 }], selfCastable: true, endsOn: 'short' },
  {
    id: 'warding-bond',
    spellId: 'spell:warding-bond',
    name: 'Warding Bond',
    mods: [{ stat: 'ac', value: 1 }, { stat: 'saves', value: 1 }],
    selfCastable: false,
    endsOn: 'short',
    reminder: 'Also resistance to all damage. It ends if you drop to 0 hit points: end it here then.'
  },
  {
    id: 'magic-weapon',
    spellId: 'spell:magic-weapon',
    name: 'Magic Weapon',
    mods: [{ stat: 'attack', value: 1 }, { stat: 'damage', value: 1 }],
    selfCastable: true,
    endsOn: 'short',
    needsWeapon: true,
    note: 'One nonmagical weapon. +2 from a level 3 to 5 slot, +3 from level 6.'
  },
  {
    id: 'aid',
    spellId: 'spell:aid',
    name: 'Aid',
    mods: [{ stat: 'hpMax', value: 5 }],
    selfCastable: true,
    endsOn: 'long',
    raisesHp: true,
    note: '+5 more for each slot level above 2.'
  }
]

/** An effect may go unnamed when it has numbers. */
export const buffName = (buff: Pick<Buff, 'label'>): string => buff.label || 'Effect'

/** The effect of the player's own casting, at the printed amounts: it follows that spell's timer. */
export const ownCasting = (preset: BuffPreset): Omit<Buff, 'id'> => ({
  label: preset.name,
  until: '',
  endsOn: null,
  preset: preset.id,
  spellId: preset.spellId,
  weaponId: null,
  mods: preset.mods.map((m) => ({ ...m }))
})

/** Whether there is something to say before adding it: which weapon, or an amount that grows with the slot. */
export const needsChoice = (preset: BuffPreset): boolean => preset.needsWeapon === true || preset.raisesHp === true

export const presetById = (id: BuffPresetId | null): BuffPreset | undefined => BUFF_PRESETS.find((p) => p.id === id)

/** "AC +2, All saves +1". Empty for a note-only effect. */
export const modsText = (mods: readonly BuffMod[]): string => mods.map((m) => `${BUFF_STAT_LABEL[m.stat]} ${signed(m.value)}`).join(', ')

/** The spells whose running timer the player may say is on themself: self-castable, running, and not already in the list. */
export function offeredPresets(play: Pick<PlayState, 'timers' | 'buffs'>): BuffPreset[] {
  return BUFF_PRESETS.filter((p) => p.selfCastable && play.timers.some((t) => t.spellId === p.spellId) && !play.buffs.some((b) => b.preset === p.id))
}
