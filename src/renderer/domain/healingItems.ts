import { ITEM_BONUS_MAX, ITEM_COUNT_MAX, ITEM_DICE_MAX, ITEM_NAME_MAX, MAX_HEALING_ITEMS, type HealingItem, type HealingItemSpec } from '@shared/constants'
import type { LogEntry, PlayState } from '@shared/schema'
import { appendCoalescedLog, appendLog, healHp, type ActionResult } from './actions'
import { deathStatus, settleDeathSaves } from './deathSaves'
import { isFace } from './diceEntry'
import { clamp } from './slots'
import { applyToTurn, turnActionOf, turnWarnings, type TurnAction } from './turn'
import { undoKey } from './undo'

/** Potions of Healing (2024), offered to fill the add form. Once added they are ordinary items. */
export const POTION_PRESETS: readonly HealingItemSpec[] = [
  { name: 'Potion of Healing', dice: 2, sides: 4, bonus: 2, action: 'bonus' },
  { name: 'Potion of Greater Healing', dice: 4, sides: 4, bonus: 4, action: 'bonus' },
  { name: 'Potion of Superior Healing', dice: 8, sides: 4, bonus: 8, action: 'bonus' },
  { name: 'Potion of Supreme Healing', dice: 10, sides: 4, bonus: 20, action: 'bonus' }
]

/** "2d4+2", "1d6", or "5" for a thing that rolls nothing. */
export function healingFormula({ dice, sides, bonus }: Pick<HealingItem, 'dice' | 'sides' | 'bonus'>): string {
  if (dice === 0) return String(bonus)
  return `${dice}d${sides}${bonus > 0 ? `+${bonus}` : ''}`
}

const whole = (n: number, min: number, max: number): boolean => Number.isInteger(n) && n >= min && n <= max

export function isValidSpec(spec: HealingItemSpec): boolean {
  const { name, dice, bonus } = spec
  return name.trim().length > 0 && name.trim().length <= ITEM_NAME_MAX && whole(dice, 0, ITEM_DICE_MAX) && whole(bonus, 0, ITEM_BONUS_MAX) && (dice > 0 || bonus > 0)
}

const specOf = ({ name, dice, sides, bonus, action }: HealingItemSpec): HealingItemSpec => ({ name: name.trim(), dice, sides, bonus, action })

const sameSpec = (a: HealingItemSpec, b: HealingItemSpec): boolean =>
  a.name === b.name && a.dice === b.dice && a.sides === b.sides && a.bonus === b.bonus && a.action === b.action

const find = (state: PlayState, id: string): HealingItem | undefined => state.healingItems.find((item) => item.id === id)

const replaced = (state: PlayState, next: HealingItem): HealingItem[] => state.healingItems.map((item) => (item.id === next.id ? next : item))

export function addItem(state: PlayState, item: HealingItem, now: number): ActionResult | null {
  if (!isValidSpec(item) || find(state, item.id) || state.healingItems.length >= MAX_HEALING_ITEMS) return null
  const added: HealingItem = { id: item.id, ...specOf(item), count: clamp(item.count, 0, ITEM_COUNT_MAX) }
  const entry: LogEntry = { t: now, kind: 'item-add', label: added.name }
  return { state: appendLog({ ...state, healingItems: [...state.healingItems, added] }, entry), undo: { kind: 'toggle' }, entry }
}

/** Change what an item is, never how many there are. Nothing for an item that is gone. */
export function editItem(state: PlayState, id: string, spec: HealingItemSpec, now: number): ActionResult | null {
  const item = find(state, id)
  if (!item || !isValidSpec(spec) || sameSpec(item, specOf(spec))) return null
  const next: HealingItem = { id, ...specOf(spec), count: item.count }
  const entry: LogEntry = { t: now, kind: 'item-edit', label: next.name }
  return { state: appendLog({ ...state, healingItems: replaced(state, next) }, entry), undo: { kind: 'toggle' }, entry }
}

export function removeItem(state: PlayState, id: string, now: number): ActionResult | null {
  const item = find(state, id)
  if (!item) return null
  const entry: LogEntry = { t: now, kind: 'item-remove', label: item.name }
  return { state: appendLog({ ...state, healingItems: state.healingItems.filter((other) => other.id !== id) }, entry), undo: { kind: 'toggle' }, entry }
}

/** Gain or lose some (bought, given away): a change, so a history correction counts from what is then carried. */
export function adjustItemCount(state: PlayState, id: string, delta: number, now: number): ActionResult | null {
  const item = find(state, id)
  if (!item || !Number.isSafeInteger(delta)) return null
  const count = clamp(item.count + delta, 0, ITEM_COUNT_MAX)
  if (count === item.count) return null
  const entry: LogEntry = { t: now, kind: 'item-count', label: item.name, amount: count }
  // A run of taps on one item is one log line; another item's line is never written over.
  const append = state.log.at(-1)?.label === item.name ? appendCoalescedLog : appendLog
  return {
    state: append({ ...state, healingItems: replaced(state, { ...item, count }) }, entry),
    undo: { kind: 'edit', key: undoKey.itemCount(id) },
    entry
  }
}

/** `self`: I drink or apply it. `given`: someone uses it on me. `ally`: I use it on someone else. */
export const ITEM_USERS = ['self', 'given', 'ally'] as const
export type ItemUser = (typeof ITEM_USERS)[number]

export interface ItemUse {
  id: string
  by: ItemUser
  /** The die faces, as rolled. They may be left out for an ally, who can roll their own. */
  faces: number[]
  /** False only for `given`: it was their potion, so none of mine is spent. */
  fromStock: boolean
}

export const itemHealing = (item: Pick<HealingItem, 'bonus'>, faces: readonly number[]): number => faces.reduce((total, face) => total + face, item.bonus)

/** What using the item does to my turn: nothing when someone else does the work, or for a thing that takes no action. */
export function itemTurnAction(item: Pick<HealingItem, 'action'>, by: ItemUser): TurnAction | null {
  return by === 'given' || item.action === 'none' ? null : turnActionOf({ castTime: item.action }, false)
}

/** Whether a use takes one of mine: always, unless someone uses their own on me. */
export const spendsStock = (by: ItemUser, fromStock: boolean): boolean => by !== 'given' || fromStock

/** Why the item cannot be used this way right now, or null when it can. */
export function itemUseBlock(state: PlayState, item: HealingItem, by: ItemUser, fromStock: boolean): string | null {
  if (by !== 'ally' && deathStatus(state.vitals.hp, state.deathSaves) === 'dead') return 'A potion cannot help the dead.'
  if (spendsStock(by, fromStock) && item.count < 1) return 'None left.'
  return null
}

export function consumeItem(state: PlayState, use: ItemUse, now: number): ActionResult | null {
  const item = find(state, use.id)
  const fromStock = spendsStock(use.by, use.fromStock)
  if (!item || itemUseBlock(state, item, use.by, fromStock) !== null) return null
  const rolled = use.faces.length === item.dice && use.faces.every((face) => isFace(face, item.sides))
  if (!rolled && !(use.by === 'ally' && use.faces.length === 0)) return null

  // At full health there is nothing to heal, and the potion is still drunk.
  const change = use.by === 'ally' ? null : healHp(state, itemHealing(item, use.faces))
  const action = itemTurnAction(item, use.by)
  const warnings = action ? turnWarnings(state.turn, action) : []
  // `on` on this entry: whether the healing was mine.
  const entry: LogEntry = { t: now, kind: 'item-use', label: item.name, amount: change?.logged ?? 0, on: use.by !== 'ally' }
  const next: PlayState = {
    ...state,
    vitals: change?.vitals ?? state.vitals,
    healingItems: fromStock ? replaced(state, { ...item, count: item.count - 1 }) : state.healingItems,
    turn: action ? applyToTurn(state.turn, { ...action, isSpellCast: false }) : state.turn
  }
  const healed = use.by === 'ally' ? `Used ${item.name} on an ally` : `${item.name}: healed ${change?.logged ?? 0}`
  return {
    state: appendLog(settleDeathSaves(next), entry),
    undo: { kind: 'cast' },
    entry,
    toast: [healed, ...(change?.notes ?? [])].join('. '),
    ...(warnings.length > 0 ? { warnings } : {})
  }
}
