// Score arithmetic only. The seed script (tsx, outside Vite) loads this file and cannot resolve aliases at runtime, so value
// imports are relative. What touches the play state is in `scoreState.ts`.
import {
  ABILITIES,
  emptyScoreChanges,
  RAISE_CAP,
  SCORE_MAX,
  SCORE_MIN,
  type ScoreChanges,
  type ScoreEffect,
  type ScoreEffectKind
} from '../../shared/constants'
import type { AbilityId, AbilitySet, Character, ScoredCharacter } from '@shared/types'
import { abilityMod } from './derived'

/**
 * The ability scores that count right now, and what follows from them (hit point maximum, armor class). Pure.
 *
 *   base      = the player's own base score, else the sheet's (items excluded)
 *   natural   = base + raises, which stop at 20 (or at the base, if that is higher)
 *   set       = the newest "exact" effect, else the highest of natural and the "floor" effects and sheet items
 *   score     = set - reductions, held to 0..30
 *
 * This is the one place that knows that order: the words (`scoreText.ts`) only print what `breakdownOf` decided.
 */

type ScoreSource = Pick<Character, 'baseAbilities' | 'abilitySets'>

/** The name a sheet item is switched off by. */
export const itemKey = (item: Pick<AbilitySet, 'ability' | 'source'>): string => `${item.ability}:${item.source}`

/** One thing that bears on a score, and whether it changes anything. */
export interface ScorePart {
  /** The effect's id, or the item's key. */
  key: string
  kind: ScoreEffectKind | 'item'
  value: number
  /** The item's name, or the effect's cause (may be empty). */
  source: string
  /** Why it changes nothing: the item is switched off, or something else decides. Null when it counts. */
  idle: 'off' | 'no-effect' | null
}

export interface ScoreBreakdown {
  ability: AbilityId
  /** The sheet's base score. */
  sheetBase: number
  /** The base in use: the player's, when they typed one. */
  base: number
  items: (AbilitySet & { key: string; on: boolean })[]
  effects: ScoreEffect[]
  /** In the order they apply: raises, then what sets the score, then reductions. */
  parts: ScorePart[]
  score: number
}

interface Candidate {
  key: string
  value: number
}

/** The set or floor that decides the score, or null when the base and raises do. A newer "exact" beats everything. */
function decidingSet(natural: number, exact: Candidate | undefined, floors: Candidate[]): Candidate | null {
  if (exact) return exact
  return floors.reduce<Candidate | null>((best, floor) => (floor.value > (best?.value ?? natural) ? floor : best), null)
}

const effectPart = (effect: ScoreEffect, counts: boolean): ScorePart => ({
  key: effect.id,
  kind: effect.kind,
  value: effect.value,
  source: effect.label,
  idle: counts ? null : 'no-effect'
})

export function breakdownOf(character: ScoreSource, changes: ScoreChanges, ability: AbilityId): ScoreBreakdown {
  const sheetBase = character.baseAbilities[ability]
  const base = changes.base[ability]?.value ?? sheetBase
  const items = character.abilitySets
    .filter((item) => item.ability === ability)
    .map((item) => ({ ...item, key: itemKey(item), on: !changes.itemsOff.includes(itemKey(item)) }))
  const effects = changes.effects.filter((e) => e.ability === ability)
  const ofKind = (kind: ScoreEffectKind): ScoreEffect[] => effects.filter((e) => e.kind === kind)

  const cap = Math.max(base, RAISE_CAP)
  let natural = base
  const raises = ofKind('raise').map((effect) => {
    const before = natural
    natural = Math.min(natural + effect.value, cap)
    return { effect, counts: natural > before }
  })
  const exact = ofKind('exact').at(-1)
  const floors = [
    ...items.filter((i) => i.on).map((i) => ({ key: i.key, value: i.value })),
    ...ofKind('floor').map((e) => ({ key: e.id, value: e.value }))
  ]
  const decider = decidingSet(natural, exact && { key: exact.id, value: exact.value }, floors)
  const reduced = ofKind('reduce').reduce((sum, e) => sum + e.value, 0)

  const parts: ScorePart[] = [
    ...raises.map(({ effect, counts }) => effectPart(effect, counts && decider === null)),
    ...items.map((i): ScorePart => ({
      key: i.key,
      kind: 'item',
      value: i.value,
      source: i.source,
      idle: !i.on ? 'off' : decider?.key === i.key ? null : 'no-effect'
    })),
    ...effects.filter((e) => e.kind === 'floor' || e.kind === 'exact').map((e) => effectPart(e, decider?.key === e.id)),
    ...ofKind('reduce').map((e) => effectPart(e, true))
  ]
  const score = Math.max(SCORE_MIN, Math.min(SCORE_MAX, (decider?.value ?? natural) - reduced))
  return { ability, sheetBase, base, items, effects, parts, score }
}

export function scoresOf(character: ScoreSource, changes: ScoreChanges): Record<AbilityId, number> {
  return Object.fromEntries(ABILITIES.map((id) => [id, breakdownOf(character, changes, id).score])) as Record<AbilityId, number>
}

const onSheet = new WeakMap<ScoreSource, Record<AbilityId, number>>()

/** The scores the sheet itself gives: its items on, no player changes. */
export function sheetScores(character: ScoreSource): Record<AbilityId, number> {
  let result = onSheet.get(character)
  if (!result) onSheet.set(character, (result = scoresOf(character, emptyScoreChanges())))
  return result
}

const cache = new WeakMap<ScoreChanges, WeakMap<Character, ScoredCharacter>>()

/** The character with its current scores. The same object until the changes do, so a component can use it as a memo key. */
export function scoredCharacter(character: Character, changes: ScoreChanges): ScoredCharacter {
  let perCharacter = cache.get(changes)
  if (!perCharacter) cache.set(changes, (perCharacter = new WeakMap()))
  let result = perCharacter.get(character)
  if (!result) perCharacter.set(character, (result = { ...character, abilities: scoresOf(character, changes) }))
  return result
}

/**
 * A changed Constitution modifier changes the maximum as though the character had always had it: one hit point per level
 * per point of modifier.
 */
export function derivedHpMax(character: Character, changes: ScoreChanges): number {
  const delta = abilityMod(scoredCharacter(character, changes).abilities.con) - abilityMod(sheetScores(character).con)
  return Math.max(1, character.hpMax + delta * character.level)
}

/** Armor class follows Dexterity only as far as the armor lets it; heavy armor (cap 0) ignores it in both directions. */
export function derivedAc(character: Character, changes: ScoreChanges): number {
  const cap = character.acDexCap
  const dexPart = (score: number): number => (cap === 0 ? 0 : Math.min(abilityMod(score), cap ?? Infinity))
  return character.ac + dexPart(scoredCharacter(character, changes).abilities.dex) - dexPart(sheetScores(character).dex)
}
