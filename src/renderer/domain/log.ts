import { ABILITY_NAMES, DEATH_SAVE_LIMIT, EXHAUSTION_MAX } from '@shared/constants'
import type { LogEntry } from '@shared/schema'
import { buffName } from './buffs'
import { CONDITION_INFO } from './conditions'
import { OVERRIDE_LABEL } from './overrides'
import { TURN_STEP_LABEL } from './labels'
import { effectText } from './scoreText'

const amountOf = (entry: LogEntry): number => Math.abs(entry.amount ?? 0)

const dieName = (entry: LogEntry): string => (entry.die === undefined ? 'a die' : `d${entry.die}`) // hand-edited entries may lack it

function viaSuffix(entry: LogEntry): string {
  switch (entry.via) {
    case 'slot':
      return entry.level ? ` (level ${entry.level} slot)` : ' (slot)' // tolerate hand-edited / older entries
    case 'free':
      return ' (free cast)'
    case 'charge':
      return ' (item charge)'
    default:
      return ''
  }
}

/** What an entry adds when it ended a concentration. Empty when it did not. */
function brokenText(entry: LogEntry, nameOf: (id: string) => string): string {
  return entry.endedSpellId ? `; concentration on ${nameOf(entry.endedSpellId)} ends` : ''
}

/** "Reaction used" / "Reaction ready". Hand-edited entries may lack either field. */
function turnStepText(entry: LogEntry): string {
  if (!entry.step) return 'A turn step changed'
  return TURN_STEP_LABEL[entry.step][entry.on === false ? 'off' : 'on']
}

/** "Fell Prone" / "No longer Prone", and what it cost when it broke concentration. Hand-edited entries may lack the condition. */
function conditionText(entry: LogEntry, nameOf: (id: string) => string): string {
  if (!entry.condition) return 'A condition changed'
  const info = CONDITION_INFO[entry.condition]
  const broken = brokenText(entry, nameOf)
  const from = entry.target ? ` (${entry.target})` : ''
  return `${entry.on === false ? info.ended : info.began}${from}${broken}`
}

/** "Frightened: from Strahd". Hand-edited entries may lack the condition. */
function conditionSourceText(entry: LogEntry): string {
  if (!entry.condition) return 'A condition changed'
  const name = CONDITION_INFO[entry.condition].name
  return entry.target ? `${name}: from ${entry.target}` : `${name}: name cleared`
}

/** "Speed (ft) set to 40", or back to the sheet's. */
function overrideText(entry: LogEntry): string {
  if (!entry.stat) return 'A number changed'
  const name = OVERRIDE_LABEL[entry.stat]
  return entry.amount === undefined ? `${name} back to the sheet's` : `${name} set to ${entry.amount}`
}

/** "Exhaustion level 2", or "Exhaustion gone". Hand-edited entries may lack the level. */
function exhaustionText(entry: LogEntry, nameOf: (id: string) => string): string {
  if (entry.amount === undefined) return 'Exhaustion changed'
  if (entry.amount === 0) return 'Exhaustion gone'
  const broken = brokenText(entry, nameOf)
  return `Exhaustion level ${entry.amount}${entry.amount >= EXHAUSTION_MAX ? ': death' : ''}${broken}`
}

/** "Death save success: 2 of 3", or "Death save success taken back: 1 of 3". Hand-edited entries may lack the tally. */
function deathSaveText(entry: LogEntry): string {
  if (!entry.save) return 'A death save changed'
  const known = entry.amount !== undefined && entry.amount >= 0 && entry.amount <= DEATH_SAVE_LIMIT
  const tally = known ? `: ${entry.amount} of ${DEATH_SAVE_LIMIT}` : ''
  return `Death save ${entry.save}${entry.on === false ? ' taken back' : ''}${tally}`
}

/** "Wisdom −3 (Mummy's curse)", "Ended: Wisdom −3", "Amulet of Health switched off". Hand-edited entries may lack fields. */
function scoreEntryText(entry: LogEntry): string {
  if (!entry.ability || !entry.mode || entry.amount === undefined) return 'An ability score changed'
  const name = ABILITY_NAMES[entry.ability]
  if (entry.mode === 'base') return entry.on === false ? `Base ${name} back to the sheet's ${entry.amount}` : `Base ${name} set to ${entry.amount}`
  if (entry.mode === 'item') return `${entry.label ?? 'Item'} ${entry.on === false ? 'switched off' : 'switched on'} (${name} ${entry.amount})`
  if (entry.mode === 'order') return `Rearranged ${name} effects: ${entry.amount}`
  const change = effectText({ ability: entry.ability, kind: entry.mode, value: entry.amount, label: entry.label ?? '' })
  return entry.on === false ? `Ended: ${change}` : change
}

/**
 * Render a structured log entry as a sentence. Wording lives here so it can change without touching saved data.
 * `counterLabel` names a resource (the raw id when omitted).
 */
export function formatLog(entry: LogEntry, nameOf: (id: string) => string = (id) => id, counterLabel: (id: string) => string = (id) => id): string {
  const name = entry.spellId ? nameOf(entry.spellId) : 'a spell'
  switch (entry.kind) {
    case 'seed':
      return 'Seeded fully rested'
    case 'cast': {
      const ended = brokenText(entry, nameOf)
      const on = entry.target ? ` on ${entry.target}` : ''
      return `Cast ${name}${on}${viaSuffix(entry)}${ended}`
    }
    case 'slot-spend':
      return `Spent a level ${entry.level} slot (manual)`
    case 'slot-restore':
      return `Restored a level ${entry.level} slot (manual)`
    case 'new-turn':
      return 'New turn'
    case 'short-rest':
      return entry.amount === undefined ? 'Short rest' : `Short rest: healed ${entry.amount}`
    case 'item-add':
      return `Added ${entry.label ?? 'an item'}`
    case 'item-edit':
      return `Changed ${entry.label ?? 'an item'}`
    case 'item-remove':
      return `Removed ${entry.label ?? 'an item'}`
    case 'item-count':
      return `${entry.label ?? 'Item'}: now ${entry.amount ?? 0}`
    case 'item-use':
      return entry.on === false ? `Used ${entry.label ?? 'an item'} on an ally` : `Used ${entry.label ?? 'an item'}: healed ${entry.amount ?? 0}`
    case 'long-rest':
      return 'Long rest'
    case 'counter': {
      const counter = entry.counterId ? counterLabel(entry.counterId) : 'a resource'
      return (entry.amount ?? 0) < 0 ? `Spent ${amountOf(entry)} ${counter}` : `Restored ${amountOf(entry)} ${counter}`
    }
    case 'hp':
      return (entry.amount ?? 0) < 0 ? `Took ${amountOf(entry)} damage` : `Healed ${amountOf(entry)}`
    case 'buff': {
      const what = buffName({ label: entry.label ?? '' })
      return entry.on === false ? `${what} ended` : `${what} is on you`
    }
    case 'temp-hp':
      return entry.amount ? `Temporary hit points set to ${entry.amount}` : 'Temporary hit points ended'
    case 'feature': {
      const used = entry.featureId ? nameOf(entry.featureId) : 'a feature'
      return (entry.amount ?? 1) > 1 ? `Used ${used} (${entry.amount})` : `Used ${used}`
    }
    case 'initiative':
      return entry.amount === undefined ? 'Initiative cleared' : `Initiative set to ${entry.amount}`
    case 'inspiration-gain':
      return `Received Bardic Inspiration (${dieName(entry)})`
    case 'inspiration-use':
      return `Used Bardic Inspiration (${dieName(entry)})`
    case 'inspiration-die':
      return `Bardic Inspiration die set to ${dieName(entry)}`
    case 'bless-gain':
      return `Blessed (${dieName(entry)})`
    case 'bless-end':
      return 'Bless ended'
    case 'bless-die':
      return `Bless die set to ${dieName(entry)}`
    case 'heroic-gain':
      return 'Gained Heroic Inspiration'
    case 'heroic-use':
      return 'Spent Heroic Inspiration'
    case 'turn-step':
      return turnStepText(entry)
    case 'timer-end':
      return `${name} has ended`
    case 'condition':
      return conditionText(entry, nameOf)
    case 'condition-source':
      return conditionSourceText(entry)
    case 'override':
      return overrideText(entry)
    case 'exhaustion':
      return exhaustionText(entry, nameOf)
    case 'concentrate': {
      const ended = brokenText(entry, nameOf)
      return `Concentrating on ${name}${ended}`
    }
    case 'death-save':
      return deathSaveText(entry)
    case 'death-save-carry':
      return entry.on === false ? 'Death save failures will not carry over' : 'Death save failures will carry over'
    case 'score':
      return scoreEntryText(entry)
    case 'target':
      return entry.target ? `${name} is on ${entry.target}` : `${name}: target cleared`
    case 'prepare':
      return `Prepared ${name}`
    case 'unprepare':
      return `Unprepared ${name}`
    case 'favorite':
      return `Starred ${name}`
    case 'unfavorite':
      return `Unstarred ${name}`
    case 'drop-concentration':
      return `Dropped concentration on ${name}`
  }
}
