import {
  ABILITIES,
  ABILITY_NAMES,
  RAISE_CAP,
  type ScoreChanges,
  type ScoreEffect,
  type ScoreEffectKind,
  type ScoreEffectRest
} from '@shared/constants'
import type { LogEntry } from '@shared/schema'
import type { AbilityId, Character } from '@shared/types'
import { breakdownOf, type ScoreBreakdown, type ScorePart } from './scores'

/** The words for score changes, shared by the stats cards, the rail panel, the log and the history preview. */

export const SCORE_KIND_LABEL: Record<ScoreEffectKind, string> = {
  reduce: 'Reduce by',
  raise: `Raise by (to ${RAISE_CAP} at most)`,
  floor: 'Item override (holds it at least here)',
  exact: 'Force to (even lower; an item override still wins)'
}

export type ScoreEndingId = 'long-rest' | 'short-rest' | 'greater-restoration' | 'remove-curse' | 'item' | 'manual' | 'other'

/** The endings offered for an effect. `until` is what is kept (it reads after "Until"); only `endsOn` acts by itself. */
export const SCORE_ENDINGS: readonly { id: ScoreEndingId; label: string; until: string; endsOn: ScoreEffectRest | null }[] = [
  { id: 'long-rest', label: 'A long rest', until: 'a long rest', endsOn: 'long' },
  { id: 'short-rest', label: 'A short or long rest', until: 'a short or long rest', endsOn: 'short' },
  { id: 'greater-restoration', label: 'Greater Restoration', until: 'Greater Restoration', endsOn: null },
  { id: 'remove-curse', label: 'Remove Curse', until: 'Remove Curse', endsOn: null },
  { id: 'item', label: 'Taking the item off', until: 'the item is taken off', endsOn: null },
  { id: 'manual', label: 'I end it', until: '', endsOn: null },
  { id: 'other', label: 'Something else…', until: '', endsOn: null }
]

/** 2024: a long rest restores a reduced ability score, unless the effect says otherwise. The rest stay until removed. */
export const DEFAULT_ENDING: Record<ScoreEffectKind, ScoreEndingId> = { reduce: 'long-rest', raise: 'manual', floor: 'item', exact: 'manual' }

/** "−3", "+2", "override 19", "forced 5". */
export function effectAmount({ kind, value }: Pick<ScoreEffect, 'kind' | 'value'>): string {
  switch (kind) {
    case 'reduce':
      return `−${value}`
    case 'raise':
      return `+${value}`
    case 'floor':
      return `override ${value}`
    case 'exact':
      return `forced ${value}`
  }
}

/** "Wisdom −3 (Mummy's curse)". */
export function effectText(effect: Pick<ScoreEffect, 'ability' | 'kind' | 'value' | 'label'>): string {
  const cause = effect.label ? ` (${effect.label})` : ''
  return `${ABILITY_NAMES[effect.ability]} ${effectAmount(effect)}${cause}`
}

/** The log entry for one effect being added (`on`) or ended. */
export function effectEntry(effect: ScoreEffect, on: boolean, now: number): LogEntry & { ability: AbilityId } {
  return { t: now, kind: 'score', ability: effect.ability, mode: effect.kind, on, amount: effect.value, ...(effect.label ? { label: effect.label } : {}) }
}

export interface ScoreLayer {
  key: string
  text: string
  /** Why it does not count, in words, so the state does not rest on colour. Absent when it does. */
  note?: 'off' | 'no effect'
}

const NOTE: Record<NonNullable<ScorePart['idle']>, NonNullable<ScoreLayer['note']>> = { off: 'off', 'no-effect': 'no effect' }

/** "−3 Mummy's curse", "+2", "Override 19 · Amulet of Health". */
function partText({ kind, value, source }: ScorePart): string {
  if (kind === 'reduce' || kind === 'raise') return [effectAmount({ kind, value }), source].filter(Boolean).join(' ')
  const verb = kind === 'exact' ? 'Forced' : 'Override'
  return [`${verb} ${value}`, source].filter(Boolean).join(' · ')
}

/** How a score is made, one line per layer: the base, then each part in the order it applies. */
export function scoreLayers({ base, sheetBase, parts }: ScoreBreakdown): ScoreLayer[] {
  return [
    { key: 'base', text: base === sheetBase ? `Base ${base}` : `Base ${base} (sheet ${sheetBase})` },
    ...parts.map((part) => ({ key: part.key, text: partText(part), ...(part.idle ? { note: NOTE[part.idle] } : {}) }))
  ]
}

/** Whether anything about this score differs from a plain sheet: worth marking on a card. */
export function isScoreAltered(breakdown: ScoreBreakdown): boolean {
  return breakdown.effects.length > 0 || breakdown.base !== breakdown.sheetBase || breakdown.items.some((i) => !i.on)
}

/** The changes that are not effects (switched-off items, typed base scores), in words. There is nothing to "end" on these. */
export function overrideTexts(character: Pick<Character, 'baseAbilities' | 'abilitySets'>, changes: ScoreChanges): string[] {
  return ABILITIES.flatMap((ability) => {
    const { items, base, sheetBase } = breakdownOf(character, changes, ability)
    return [
      ...items.filter((i) => !i.on).map((i) => `${i.source} switched off (${ABILITY_NAMES[ability]})`),
      ...(base === sheetBase ? [] : [`Base ${ABILITY_NAMES[ability]} ${base} (sheet ${sheetBase})`])
    ]
  })
}
