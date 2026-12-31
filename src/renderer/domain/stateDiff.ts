import { ABILITIES, ABILITY_NAMES, OVERRIDE_STATS } from '@shared/constants'
import type { PlayState } from '@shared/schema'
import type { Catalog } from './catalog'
import { buffName } from './buffs'
import { conditionName } from './conditions'
import { sameValue } from './equal'
import { OVERRIDE_LABEL } from './overrides'
import { scoresOf, stackKeys } from './scores'
import { effectText, overrideTexts } from './scoreText'

/**
 * What a correction would change on the sheet, in words. One describer per part of the play state; the keys each one covers are
 * listed in `DIFF_KEYS`, which a test holds against the schema so a new field cannot be left out. Keys nobody words (`GENERIC`) are
 * still reported, as "<key> changes", so a field added later never makes a real difference look empty.
 */
type Describer = (from: PlayState, to: PlayState, catalog: Catalog) => string[]

const VITAL_LABELS = { hp: 'Hit points', tempHp: 'Temporary hit points', hpMax: 'Maximum hit points', ac: 'Armor class' } as const

const orNone = (value: unknown): string => (value === null || value === undefined ? 'none' : String(value))
const heldText = (held: boolean): string => (held ? 'held' : 'not held')
const onText = (on: boolean): string => (on ? 'on' : 'off')
const timerText = (seconds: number | undefined): string => (seconds === undefined ? 'not running' : `${seconds} s left`)

/** Every key whose value differs between two records, in a stable order. */
function differingKeys(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => !sameValue(a[key], b[key])).sort()
}

function describeSetChange<Id extends string>(label: string, before: readonly Id[], after: readonly Id[], nameOf: (id: Id) => string): string[] {
  const added = after.filter((id) => !before.includes(id)).map(nameOf)
  const removed = before.filter((id) => !after.includes(id)).map(nameOf)
  const parts: string[] = []
  if (added.length > 0) parts.push(`+ ${added.join(', ')}`)
  if (removed.length > 0) parts.push(`− ${removed.join(', ')}`)
  return parts.length > 0 ? [`${label}: ${parts.join('; ')}`] : []
}

const timersByName = (state: PlayState): Record<string, number> => Object.fromEntries(state.timers.map((t) => [t.spellId, t.remaining]))

/** Each describer with the play-state keys it owns. */
const DESCRIBERS: readonly { keys: readonly string[]; describe: Describer }[] = [
  {
    keys: ['vitals'],
    describe: (from, to) =>
      (Object.keys(VITAL_LABELS) as (keyof typeof VITAL_LABELS)[])
        .filter((key) => from.vitals[key] !== to.vitals[key])
        .map((key) => `${VITAL_LABELS[key]}: ${from.vitals[key]} → ${to.vitals[key]}`)
  },
  {
    keys: ['slotsUsed'],
    describe: (from, to) => differingKeys(from.slotsUsed, to.slotsUsed).map((level) => `Level ${level} slots used: ${from.slotsUsed[level] ?? 0} → ${to.slotsUsed[level] ?? 0}`)
  },
  {
    keys: ['counters'],
    describe: (from, to, catalog) =>
      differingKeys(from.counters, to.counters).map((id) => `${catalog.counterById(id)?.label ?? id} used: ${from.counters[id] ?? 0} → ${to.counters[id] ?? 0}`)
  },
  {
    keys: ['concentration'],
    describe: (from, to, catalog) => {
      const name = (id: string | null): string => (id ? catalog.nameOf(id) : 'none')
      return from.concentration === to.concentration ? [] : [`Concentration: ${name(from.concentration)} → ${name(to.concentration)}`]
    }
  },
  {
    keys: ['timers'],
    describe: (from, to, catalog) => {
      const before = timersByName(from)
      const after = timersByName(to)
      const onWhom = (state: PlayState, id: string): string | undefined => state.timers.find((t) => t.spellId === id)?.target
      return [
        ...differingKeys(before, after).map((id) => `${catalog.nameOf(id)} timer: ${timerText(before[id])} → ${timerText(after[id])}`),
        // Only for a spell running on both sides: a timer that starts or stops has said so above.
        ...from.timers
          .filter((t) => t.spellId in after && onWhom(from, t.spellId) !== onWhom(to, t.spellId))
          .map((t) => `${catalog.nameOf(t.spellId)} is on: ${orNone(onWhom(from, t.spellId))} → ${orNone(onWhom(to, t.spellId))}`)
      ]
    }
  },
  {
    keys: ['buffs'],
    describe: (from, to) => {
      if (sameValue(from.buffs, to.buffs)) return []
      const ids = (state: PlayState): string[] => state.buffs.map((b) => b.id)
      const nameOf = (id: string): string => buffName([...from.buffs, ...to.buffs].find((b) => b.id === id) ?? { label: '' })
      const changed = describeSetChange('Effects', ids(from), ids(to), nameOf)
      return changed.length > 0 ? changed : ['Effects change how they end']
    }
  },
  {
    keys: ['healingItems'],
    describe: (from, to) => {
      const byId = (state: PlayState): Map<string, PlayState['healingItems'][number]> => new Map(state.healingItems.map((item) => [item.id, item]))
      const before = byId(from)
      const after = byId(to)
      return [...new Set([...before.keys(), ...after.keys()])].flatMap((id) => {
        const was = before.get(id)
        const is = after.get(id)
        if (!was || !is) return [was ? `${was.name}: removed` : `${is?.name}: added`]
        if (sameValue(was, is)) return []
        return [was.count === is.count ? `${is.name}: details changed` : `${is.name} carried: ${was.count} → ${is.count}`]
      })
    }
  },
  { keys: ['prepared'], describe: (from, to, catalog) => describeSetChange('Prepared', from.prepared, to.prepared, catalog.nameOf) },
  { keys: ['favorites'], describe: (from, to, catalog) => describeSetChange('Favorites', from.favorites, to.favorites, catalog.nameOf) },
  { keys: ['initiative'], describe: (from, to) => (from.initiative === to.initiative ? [] : [`Initiative: ${orNone(from.initiative)} → ${orNone(to.initiative)}`]) },
  {
    keys: ['inspiration'],
    describe: (from, to) => [
      ...(from.inspiration.held === to.inspiration.held ? [] : [`Bardic Inspiration: ${heldText(from.inspiration.held)} → ${heldText(to.inspiration.held)}`]),
      ...(from.inspiration.die === to.inspiration.die ? [] : [`Bardic Inspiration die: d${from.inspiration.die} → d${to.inspiration.die}`])
    ]
  },
  {
    keys: ['bless'],
    describe: (from, to) => [
      ...(from.bless.held === to.bless.held ? [] : [`Bless: ${heldText(from.bless.held)} → ${heldText(to.bless.held)}`]),
      ...(from.bless.die === to.bless.die ? [] : [`Bless die: d${from.bless.die} → d${to.bless.die}`])
    ]
  },
  {
    keys: ['heroicInspiration'],
    describe: (from, to) => (from.heroicInspiration === to.heroicInspiration ? [] : [`Heroic Inspiration: ${heldText(from.heroicInspiration)} → ${heldText(to.heroicInspiration)}`])
  },
  {
    keys: ['conditions', 'conditionSources'],
    describe: (from, to) => [
      ...describeSetChange('Conditions', from.conditions, to.conditions, conditionName),
      // Only for a condition on both sides: one that starts or ends has said so above.
      ...from.conditions
        .filter((id) => to.conditions.includes(id) && from.conditionSources[id] !== to.conditionSources[id])
        .map((id) => `${conditionName(id)} is from: ${orNone(from.conditionSources[id])} → ${orNone(to.conditionSources[id])}`)
    ]
  },
  {
    keys: ['overrides'],
    describe: (from, to) =>
      OVERRIDE_STATS.filter((stat) => from.overrides[stat]?.value !== to.overrides[stat]?.value).map(
        (stat) => `${OVERRIDE_LABEL[stat]} set by you: ${orNone(from.overrides[stat]?.value)} → ${orNone(to.overrides[stat]?.value)}`
      )
  },
  { keys: ['exhaustion'], describe: (from, to) => (from.exhaustion === to.exhaustion ? [] : [`Exhaustion: ${from.exhaustion} → ${to.exhaustion}`]) },
  {
    keys: ['deathSaves', 'carryDeathFailures', 'rememberedFailures'],
    describe: (from, to) => [
      ...(from.carryDeathFailures === to.carryDeathFailures ? [] : [`Carry death save failures: ${onText(from.carryDeathFailures)} → ${onText(to.carryDeathFailures)}`]),
      ...(from.rememberedFailures === to.rememberedFailures ? [] : [`Remembered death save failures: ${from.rememberedFailures} → ${to.rememberedFailures}`]),
      ...(from.deathSaves.successes === to.deathSaves.successes ? [] : [`Death save successes: ${from.deathSaves.successes} → ${to.deathSaves.successes}`]),
      ...(from.deathSaves.failures === to.deathSaves.failures ? [] : [`Death save failures: ${from.deathSaves.failures} → ${to.deathSaves.failures}`])
    ]
  },
  {
    keys: ['scoreChanges'],
    describe: (from, to, catalog) => {
      const before = scoresOf(catalog.character, from.scoreChanges)
      const after = scoresOf(catalog.character, to.scoreChanges)
      // Compared by id, so ending one of two identical effects still shows; worded only for display.
      const effects = [...from.scoreChanges.effects, ...to.scoreChanges.effects]
      const effectName = (id: string): string => {
        const effect = effects.find((e) => e.id === id)
        return effect ? effectText(effect) : id
      }
      const ids = (state: PlayState): string[] => state.scoreChanges.effects.map((e) => e.id)
      const overrides = (state: PlayState): string[] => overrideTexts(catalog.character, state.scoreChanges)
      return [
        ...ABILITIES.filter((id) => before[id] !== after[id]).map((id) => `${ABILITY_NAMES[id]}: ${before[id]} → ${after[id]}`),
        ...describeSetChange('Ability effects', ids(from), ids(to), effectName),
        ...ABILITIES.filter((id) => {
          // Only what is on both sides: adding or ending an effect is not a rearrangement.
          const before = stackKeys(catalog.character, from.scoreChanges, id)
          const after = stackKeys(catalog.character, to.scoreChanges, id)
          return !sameValue(before.filter((k) => after.includes(k)), after.filter((k) => before.includes(k)))
        }).map((id) => `${ABILITY_NAMES[id]} effects: rearranged`),
        ...describeSetChange('Ability scores', overrides(from), overrides(to), (text) => text)
      ]
    }
  },
  { keys: ['turn'], describe: (from, to) => (sameValue(from.turn, to.turn) ? [] : ['This turn: the marked steps change']) }
]

/** Reported only as "<key> changes", on purpose: nothing in a history step edits them today. */
const GENERIC = ['roleOverrides']
/** A replay rewrites the log, and the schema version never moves. */
const IGNORED = ['schemaVersion', 'log']

/** Every play-state key the diff words, reports generically or ignores on purpose; a test fails when the schema grows one that is none of those. */
export const DIFF_KEYS: readonly string[] = [...DESCRIBERS.flatMap((d) => d.keys), ...GENERIC, ...IGNORED]

const PLAY_RECORD = (state: PlayState): Record<string, unknown> => ({ ...state })

/** The keys that no describer words, reported as "<key> changes". */
const describeUnworded: Describer = (from, to) => {
  const worded = new Set([...DESCRIBERS.flatMap((d) => d.keys), ...IGNORED])
  return differingKeys(PLAY_RECORD(from), PLAY_RECORD(to))
    .filter((key) => !worded.has(key))
    .map((key) => `${key} changes`)
}

export function describeDifference(from: PlayState, to: PlayState, catalog: Catalog): string[] {
  return [...DESCRIBERS.flatMap((d) => d.describe(from, to, catalog)), ...describeUnworded(from, to, catalog)]
}

/** True when the two sheets differ anywhere but in the log (which a replay always rewrites). */
export function sheetDiffers(from: PlayState, to: PlayState): boolean {
  return !sameValue({ ...from, log: [] }, { ...to, log: [] })
}
