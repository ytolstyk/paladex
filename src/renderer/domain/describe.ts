import type { Feature, Spell, Weapon, WeaponMastery } from '@shared/types'
import type { Catalog } from './catalog'
import { CAST_LABEL } from './labels'

const labelOf = (catalog: Catalog, counterId: string): string => catalog.counterById(counterId)?.label ?? counterId

/** What casting a spell can cost, in the order the app offers it: "a free cast (Free Divine Smite), then a spell slot". */
export function describeSpellCost(spell: Spell, catalog: Catalog): string {
  const parts = spell.costs.map((cost) => {
    switch (cost.kind) {
      case 'none':
        return 'nothing (a cantrip)'
      case 'slot':
        return 'a spell slot'
      case 'free':
        return `a free cast (${labelOf(catalog, cost.counterId)})`
      case 'charge':
        return `a charge (${labelOf(catalog, cost.counterId)})`
    }
  })
  return parts.join(', then ')
}

/** What using a feature spends: "1 use of Channel Divinity", or "any amount from Lay On Hands". */
export function describeFeatureCost(feature: Feature, catalog: Catalog): string {
  const counter = labelOf(catalog, feature.counterId)
  if (feature.spend.kind === 'uses') return `1 use of ${counter}`
  return feature.spend.maxPerUse
    ? `up to ${feature.spend.maxPerUse} from ${counter} at once`
    : `any amount from ${counter}`
}

const LEVEL_NAME = ['Cantrip', '1st-level', '2nd-level', '3rd-level', '4th-level', '5th-level']

/** "2nd-level Enchantment" / "Enchantment cantrip". */
export function describeSpellKind(spell: Spell): string {
  return spell.level === 0 ? `${spell.school} cantrip` : `${LEVEL_NAME[spell.level] ?? `Level ${spell.level}`} ${spell.school}`
}

const SOURCE_NAME = { class: 'Class feature', race: 'Species feature', homebrew: 'DM homebrew feature' } as const
export function describeFeatureKind(feature: Feature): string {
  return SOURCE_NAME[feature.source]
}

/** "Action", "Bonus action", "Action, with the Attack action", "10 minutes". */
export function describeCastTime(thing: Pick<Spell, 'castTime' | 'castingNote'> | Pick<Feature, 'castTime' | 'timing'>): string {
  const base = CAST_LABEL[thing.castTime]
  if ('castingNote' in thing && thing.castingNote) return thing.castingNote
  if ('timing' in thing && thing.timing) return `${base}, ${thing.timing}`
  return base
}

/** "Magic melee weapon, Halberd". */
export function describeWeaponKind(weapon: Weapon): string {
  const reach = weapon.melee ? 'melee' : 'ranged'
  const label = weapon.magic ? `Magic ${reach}` : weapon.melee ? 'Melee' : 'Ranged'
  return `${label} weapon, ${weapon.baseType}`
}

export type MasteryTone = 'mastery' | 'muted'

/** How a weapon's mastery reads: lit when the character chose it, struck through ("not mastered") when not. Never hidden. */
export function describeMastery(mastery: WeaponMastery): { tone: MasteryTone; label: string; tooltip: string } {
  return mastery.known
    ? { tone: 'mastery', label: mastery.name, tooltip: mastery.text }
    : {
        tone: 'muted',
        label: `${mastery.name}, not mastered`,
        tooltip: `You have not chosen the ${mastery.name} mastery for this kind of weapon. ${mastery.text}`
      }
}

/** The non-empty lines of a multi-line text, one paragraph each. */
export function paragraphsOf(text: string | undefined): string[] {
  return text ? text.split('\n').filter((line) => line.trim() !== '') : []
}

export interface TextTable {
  head: string[]
  rows: string[][]
}

export type TextBlock = { text: string; table?: never } | { table: TextTable; text?: never }

/**
 * Paragraphs and tables, in order. The importer flattens a sheet table to one line per row with `|` between cells, so two or
 * more such lines in a row are a table whose first line is its header. A repeated header (a stat block split in two) is dropped.
 */
export function textBlocks(text: string | undefined): TextBlock[] {
  const blocks: TextBlock[] = []
  let run: string[] = []
  const flush = (): void => {
    const [head, ...rows] = run.map((line) => line.split('|').map((cell) => cell.trim()))
    if (head && rows.length > 0) {
      const repeatsHead = (row: string[]): boolean => row.join('|') === head.join('|')
      blocks.push({ table: { head, rows: rows.filter((row) => !repeatsHead(row)) } })
    } else blocks.push(...run.map((line) => ({ text: line })))
    run = []
  }
  for (const line of paragraphsOf(text)) {
    if (line.includes('|')) run.push(line)
    else {
      flush()
      blocks.push({ text: line })
    }
  }
  flush()
  return blocks
}

/** "1 spell" / "3 spells". */
export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`
