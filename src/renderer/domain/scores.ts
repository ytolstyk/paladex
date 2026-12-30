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
import { sameValue } from './equal'

/**
 * The ability scores that count right now, and what follows from them (hit point maximum, armor class). Pure.
 *
 * A score is its base (the player's own, else the sheet's) with a stack of effects and sheet items applied one after another:
 *
 *   reduce  takes points off            raise  adds points, stopping at 20 (or at the base, if that is higher)
 *   exact   sets it, even downward      floor, item  set it to at least their value (how magic items are worded)
 *
 * held to 0..30 after each step. The order is `stackKeys`: what the player arranged, and otherwise a worn item first with each new
 * effect applied after it. This is the one place that knows that: the words (`scoreText.ts`) only print what `breakdownOf` decided.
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
  /** The score after this step. */
  total: number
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
  /** In the order they apply. */
  parts: ScorePart[]
  score: number
}

type Step = Omit<ScorePart, 'total' | 'idle'> & { off: boolean }

/** The order a save from before reordering was worked out in: raises, forced scores, reductions, then what overrides them. */
export function legacyOrder(itemKeys: readonly string[], effects: readonly ScoreEffect[]): string[] {
  const rank: Record<ScoreEffectKind, number> = { raise: 0, exact: 1, reduce: 2, floor: 3 }
  return [...[...effects].sort((a, b) => rank[a.kind] - rank[b.kind]).map((e) => e.id), ...itemKeys]
}

/** The sheet's items that can set this score, by key. */
export const itemKeysFor = (character: ScoreSource, ability: AbilityId): string[] =>
  character.abilitySets.filter((i) => i.ability === ability).map(itemKey)

/** The keys someone placed (the player, or the old order for a save from before reordering), dead and repeated ones left out. */
export function placedKeys(character: ScoreSource, changes: Pick<ScoreChanges, 'effects' | 'order'>, ability: AbilityId): string[] {
  const items = itemKeysFor(character, ability)
  const effects = changes.effects.filter((e) => e.ability === ability)
  const listed = changes.order ? (changes.order[ability] ?? []) : effects.length > 0 ? legacyOrder(items, effects) : []
  const known = new Set([...items, ...effects.map((e) => e.id)])
  return [...new Set(listed)].filter((key) => known.has(key))
}

/**
 * The keys of one score's stack, first applied first. What was placed is kept; a sheet item not placed comes first (it has been
 * worn all along) and an effect not placed comes last, so a new one applies to whatever is there, item included.
 */
export function stackKeys(character: ScoreSource, changes: ScoreChanges, ability: AbilityId): string[] {
  const placed = placedKeys(character, changes, ability)
  const has = new Set(placed)
  const effects = changes.effects.filter((e) => e.ability === ability).map((e) => e.id)
  return [...itemKeysFor(character, ability).filter((k) => !has.has(k)), ...placed, ...effects.filter((id) => !has.has(id))]
}

/** The changes with one score's stack arranged as given. */
export const arranged = (changes: ScoreChanges, ability: AbilityId, keys: string[]): ScoreChanges => ({
  ...changes,
  order: { ...changes.order, [ability]: keys }
})

/** An order being tried out, and the stack it was made from. */
export interface OrderDraft {
  from: string[]
  keys: string[]
}

/** The drafted order, while it still belongs to the stack in force: adding or ending an effect (or Undo) puts it aside. */
export const draftKeys = (draft: OrderDraft | null, committed: string[]): string[] | null =>
  draft && sameValue(draft.from, committed) ? draft.keys : null

/** The draft after swapping a row with its neighbour; null once that is back to the order in force. */
export function moveInDraft(committed: string[], shown: string[], index: number, by: -1 | 1): OrderDraft | null {
  const keys = [...shown]
  const [a, b] = [shown[index], shown[index + by]]
  if (a === undefined || b === undefined) return null
  keys[index] = b
  keys[index + by] = a
  return sameValue(keys, committed) ? null : { from: committed, keys }
}

const clamp = (score: number): number => Math.max(SCORE_MIN, Math.min(SCORE_MAX, score))

function apply(score: number, { kind, value, off }: Step, cap: number): number {
  if (off) return score
  switch (kind) {
    case 'reduce':
      return clamp(score - value)
    case 'raise':
      return score >= cap ? score : clamp(Math.min(score + value, cap))
    case 'exact':
      return clamp(value)
    case 'floor':
    case 'item':
      return clamp(Math.max(score, value))
  }
}

/** The score after each step. */
function totalsOf(base: number, steps: readonly Step[], cap: number): number[] {
  let score = base
  return steps.map((step) => (score = apply(score, step, cap)))
}

/**
 * Whether each step matters. It does not when it leaves the score where it was, or when a later step sets the score (a forced
 * score, or an override that lifts it) and the result is the same without it.
 */
function idleParts(base: number, steps: Step[], cap: number): ScorePart[] {
  const totals = totalsOf(base, steps, cap)
  const before = (i: number): number => totals[i - 1] ?? base
  const sets = steps.map(({ kind, off }, i) => !off && (kind === 'exact' || ((kind === 'floor' || kind === 'item') && totals[i]! > before(i))))
  return steps.map(({ off, ...step }, i) => {
    const total = totals[i]!
    const isOverwritten = (): boolean =>
      sets.slice(i + 1).some(Boolean) && totalsOf(base, steps.filter((_, j) => j !== i), cap).at(-1) === totals.at(-1)
    const idle = off ? 'off' : total === before(i) || isOverwritten() ? 'no-effect' : null
    return { ...step, total, idle }
  })
}

export function breakdownOf(character: ScoreSource, changes: ScoreChanges, ability: AbilityId): ScoreBreakdown {
  const sheetBase = character.baseAbilities[ability]
  const base = changes.base[ability]?.value ?? sheetBase
  const items = character.abilitySets
    .filter((item) => item.ability === ability)
    .map((item) => ({ ...item, key: itemKey(item), on: !changes.itemsOff.includes(itemKey(item)) }))
  const effects = changes.effects.filter((e) => e.ability === ability)

  const stepByKey = new Map<string, Step>([
    ...items.map((i): [string, Step] => [i.key, { key: i.key, kind: 'item', value: i.value, source: i.source, off: !i.on }]),
    ...effects.map((e): [string, Step] => [e.id, { key: e.id, kind: e.kind, value: e.value, source: e.label, off: false }])
  ])
  const steps = stackKeys(character, changes, ability).map((key) => stepByKey.get(key)!)
  const parts = idleParts(base, steps, Math.max(base, RAISE_CAP))
  return { ability, sheetBase, base, items, effects, parts, score: clamp(parts.at(-1)?.total ?? base) }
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
