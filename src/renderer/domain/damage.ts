import type { Payment, Spell, Weapon } from '@shared/types'
import type { PlayState } from '@shared/schema'
import type { Catalog } from './catalog'
import { samePayment } from './cost'
import { parseDice } from './diceEntry'
import { isPrepared } from './prepared'
import { unarmedStrike, weaponAttack, type AttackContext } from './attacks'
import { abilityMod } from './derived'
import type { Modifiers } from './modifiers'
import { RIDER_DICE, type AttackKind } from './riderDice'

/** One source of damage: `count` dice of `sides`, plus a flat number that a critical hit does not double. */
export interface DamageGroup {
  id: string
  label: string
  type: string
  count: number
  sides: number
  flat: number
}

export interface ChosenRider {
  spellId: string
  name: string
  /** The slot level behind it; the spell's own level for a free cast. */
  level: number
  /** The spell's own level. */
  spellLevel: number
}

export interface DamageInput {
  /** Null is an Unarmed Strike. */
  weapon: Weapon | null
  character: AttackContext
  mods: Modifiers
  crit: boolean
  twoHanded: boolean
  /** The second target of Cleave: no ability modifier unless it is negative. */
  cleave: boolean
  vsFiend: boolean
  riders: readonly ChosenRider[]
}

export const WEAPON_GROUP = 'weapon'

export const attackKindOf = (weapon: Weapon | null): AttackKind => (weapon === null ? 'unarmed' : weapon.melee ? 'melee' : 'ranged')

export function riderCount(spellId: string, level: number, spellLevel: number, vsFiend: boolean): number {
  const rider = RIDER_DICE[spellId]
  if (!rider) return 0
  return rider.base + rider.perLevel * Math.max(0, level - spellLevel) + (vsFiend && rider.extraVsFiend ? 1 : 0)
}

function baseGroup({ weapon, character, mods, twoHanded, cleave }: DamageInput): DamageGroup {
  if (!weapon) {
    const { flatDamage, damageType } = unarmedStrike(character, mods)
    return { id: WEAPON_GROUP, label: 'Unarmed Strike', type: damageType, count: 0, sides: 1, flat: flatDamage }
  }
  const attack = weaponAttack(weapon, character, mods)
  const dice = (twoHanded && weapon.damage.versatile) || weapon.damage.dice
  const [count = 0, sides = 1] = dice.split('d').map(Number)
  const ability = Math.max(0, abilityMod(character.abilities[attack.ability]))
  return { id: WEAPON_GROUP, label: weapon.name, type: attack.damageType, count, sides, flat: attack.damageMod - (cleave ? ability : 0) }
}

/** Everything one hit deals. A critical hit doubles the number of dice in every group, never the flat part. */
export function damageGroups(input: DamageInput): DamageGroup[] {
  const kind = attackKindOf(input.weapon)
  const riders = input.riders.flatMap(({ spellId, name, level, spellLevel }): DamageGroup[] => {
    const rider = RIDER_DICE[spellId]
    if (!rider?.on.includes(kind)) return []
    return [{ id: spellId, label: name, type: rider.type, count: riderCount(spellId, level, spellLevel, input.vsFiend), sides: rider.sides, flat: 0 }]
  })
  return [baseGroup(input), ...riders].map((group) => (input.crit ? { ...group, count: group.count * 2 } : group))
}

export interface DamageTotal {
  total: number
  byType: { type: string; amount: number }[]
  /** Dice still to be rolled: the totals leave them out. */
  missing: number
}

const sumOf = (faces: readonly number[]): number => faces.reduce((a, b) => a + b, 0)

/** Savage Attacker: the second roll of the weapon's dice counts instead when it is complete and higher. */
export function betterRoll(first: readonly number[] | null, second: readonly number[] | null): readonly number[] | null {
  return first && second && sumOf(second) > sumOf(first) ? second : first
}

/** `faces[id]` is that group's rolled dice, or null while any is missing. No type ever goes below 0. */
export function totalDamage(groups: readonly DamageGroup[], faces: Readonly<Record<string, readonly number[] | null>>): DamageTotal {
  const byType = new Map<string, number>()
  let missing = 0
  for (const group of groups) {
    const rolled = group.count === 0 ? [] : faces[group.id]
    if (!rolled) missing += group.count
    byType.set(group.type, (byType.get(group.type) ?? 0) + group.flat + sumOf(rolled ?? []))
  }
  const list = [...byType].map(([type, amount]) => ({ type, amount: Math.max(0, amount) }))
  return { total: sumOf(list.map((t) => t.amount)), byType: list, missing }
}

/** A smite already cast: `level` null for a free cast, `t` tells one casting from another. */
export interface PriorSmite {
  spellId: string
  level: number | null
  t: number
}

/** The feat that lets the weapon's dice be rolled twice. */
export const SAVAGE_ATTACKER_TRAIT = 'trait:savage-attacker'

/** Riders that are switched on and off (Hunter's Mark, Divine Favor): every one that is not a smite. */
export const TOGGLED_RIDERS: readonly string[] = Object.entries(RIDER_DICE).flatMap(([id, rider]) => (rider.smite ? [] : [id]))

/** What a damage roll starts from: read once, since casting a smite can end a running spell under the roll. */
export interface DamageSetup {
  /** Prepared smites this kind of attack can carry. */
  smites: Spell[]
  /** Toggled riders worth offering (prepared or running), and those already running. */
  offered: Spell[]
  running: string[]
  /** A smite cast this turn whose dice have not been rolled yet (`used`: the `t` of the one that has). */
  prior: PriorSmite | null
}

export function damageSetup(play: PlayState, catalog: Catalog, kind: AttackKind, used: number | null): DamageSetup {
  const carried = catalog.spells.filter((s) => RIDER_DICE[s.id]?.on.includes(kind))
  const toggled = carried.filter((s) => TOGGLED_RIDERS.includes(s.id))
  const running = toggled.map((s) => s.id).filter((id) => play.concentration === id || play.timers.some((t) => t.spellId === id))
  const done = smiteThisTurn(play)
  return {
    smites: carried.filter((s) => RIDER_DICE[s.id]?.smite && isPrepared(play, s)),
    offered: toggled.filter((s) => running.includes(s.id) || isPrepared(play, s)),
    running,
    prior: done && done.t !== used && carried.some((s) => s.id === done.spellId) ? done : null
  }
}

export const chosenRider = (spell: Spell, level: number): ChosenRider => ({ spellId: spell.id, name: spell.name, level, spellLevel: spell.level })

/** The payment the player picked while it can still be paid, else the one that matches the dice's level, else the spell's first. */
export function smitePayment(costs: readonly Payment[], level: number, spellLevel: number, picked: Payment | null): Payment | null {
  const match = costs.find((c) => c.kind === 'slot' && c.level === level) ?? (level === spellLevel ? costs.find((c) => c.kind === 'free') : undefined)
  return (picked && costs.find((c) => samePayment(c, picked))) ?? match ?? costs[0] ?? null
}

/** The slot level a payment gives the dice. A free cast or a charge is at the spell's own level. */
export const paymentLevel = (payment: Payment, spellLevel: number): number => (payment.kind === 'slot' ? payment.level : spellLevel)

/** Where the typed dice of a group are kept: by die size too, so a smite swapped for another never keeps an impossible face. */
export const diceKey = (groupId: string, sides: number): string => `${groupId}:${sides}`
export const savageKey = (sides: number): string => diceKey('savage', sides)

/** Each group's faces from the typed text, with Savage Attacker's better weapon roll in place when it is on. */
export function facesByGroup(groups: readonly DamageGroup[], texts: Readonly<Record<string, readonly string[]>>, savage: boolean): Record<string, readonly number[] | null> {
  return Object.fromEntries(
    groups.map((group) => {
      const roll = (key: string): number[] | null => parseDice(texts[key] ?? [], group.count, group.sides)
      const first = roll(diceKey(group.id, group.sides))
      return [group.id, savage && group.id === WEAPON_GROUP ? betterRoll(first, roll(savageKey(group.sides))) : first]
    })
  )
}

/** The smite cast this turn, if any, so its dice can be rolled after casting it from its card. A free cast counts as level `null`. */
export function smiteThisTurn(play: Pick<PlayState, 'turn' | 'log'>): PriorSmite | null {
  if (play.turn.castsSinceNewTurn === 0) return null
  for (let i = play.log.length - 1; i >= 0; i--) {
    const entry = play.log[i]!
    if (entry.kind === 'new-turn' || entry.kind === 'short-rest' || entry.kind === 'long-rest') return null
    if (entry.kind === 'cast' && entry.spellId && RIDER_DICE[entry.spellId]?.smite) return { spellId: entry.spellId, level: entry.level ?? null, t: entry.t }
  }
  return null
}
