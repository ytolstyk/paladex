// Zod-free constants shared by every process. The renderer and preload may import this file freely;
// they must NOT import `schema.ts` at runtime (that pulls zod into their bundles).

import type { AbilityId } from './types'

export const SCHEMA_VERSION = 1 as const

/** Newest action-log entries kept in persisted state (bounds file size and undo snapshots). */
export const LOG_CAP = 200

/** The six abilities, in the order the sheet prints them. */
export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const

/** The least value a player can type for a score or an effect. */
export const SCORE_VALUE_MIN = 1
/** A save DC is this plus proficiency plus a modifier. */
export const SAVE_DC_BASE = 8
/** Stands for a save DC in a seeded feature's tag and text, since the score behind it can change. */
export const SAVE_DC_SLOT = '{dc}'
/** The range a score is held to. 0 is possible (a Shadow drains Strength); 30 is the rules' ceiling. */
export const SCORE_MIN = 0
export const SCORE_MAX = 30
/** A raise (an Ioun stone, a blessing) stops here, as the 2024 items word it. Only a "set to" goes higher. */
export const RAISE_CAP = 20
/**
 * How a temporary effect changes a score. `exact` forces the score even downward (a curse), and reductions come off it (or off the
 * natural score). `floor` is how magic items word it ("your score is 19"): when it is above what is left, it overrides it.
 */
export const SCORE_EFFECT_KINDS = ['reduce', 'raise', 'floor', 'exact'] as const
export type ScoreEffectKind = (typeof SCORE_EFFECT_KINDS)[number]
/** The rests that end an effect by themselves. Anything else ("Greater Restoration") is a note, and the player ends it. */
export const SCORE_EFFECT_RESTS = ['short', 'long'] as const
export type ScoreEffectRest = (typeof SCORE_EFFECT_RESTS)[number]
export const MAX_SCORE_EFFECTS = 30
export const SCORE_LABEL_MAX = 60
export const SCORE_UNTIL_MAX = 80

/** One temporary change to one ability score, added by the player. */
export interface ScoreEffect {
  id: string
  ability: AbilityId
  kind: ScoreEffectKind
  /** The points added or taken (`reduce`, `raise`), or the score set (`floor`, `exact`). 1 to `SCORE_MAX`. */
  value: number
  /** What did it ("Mummy's curse"). May be empty. */
  label: string
  /** What ends it, in the player's words. May be empty. */
  until: string
  /** The rest that ends it by itself (a short-rest effect also ends on a long rest), or null. */
  endsOn: ScoreEffectRest | null
}

/** The player's own base score, and the sheet score it replaced: when a re-import changes that, the sheet wins again. */
export interface BaseOverride {
  value: number
  sheetWas: number
}

export interface ScoreChanges {
  base: Partial<Record<AbilityId, BaseOverride>>
  /** Items on the sheet that set a score, switched off (unattuned, lost): `itemKey`s. */
  itemsOff: string[]
  /** In the order they were added: the newest "exact" wins. */
  effects: ScoreEffect[]
}

export function emptyScoreChanges(): ScoreChanges {
  return { base: {}, itemsOff: [], effects: [] }
}

/** What a `score` log entry changed: one of the effect kinds, the base score, or an item on the sheet. */
export const SCORE_LOG_MODES = [...SCORE_EFFECT_KINDS, 'base', 'item'] as const

/** Ability names as the rules print them. The importer lowercases them to match D&D Beyond's modifier subtypes. */
export const ABILITY_NAMES = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma'
} as const satisfies Record<(typeof ABILITIES)[number], string>

/** The 18 skills of the 2024 rules and the ability each is rolled with, in the order the sheet lists them. */
export const SKILLS = [
  { id: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { id: 'animal-handling', name: 'Animal Handling', ability: 'wis' },
  { id: 'arcana', name: 'Arcana', ability: 'int' },
  { id: 'athletics', name: 'Athletics', ability: 'str' },
  { id: 'deception', name: 'Deception', ability: 'cha' },
  { id: 'history', name: 'History', ability: 'int' },
  { id: 'insight', name: 'Insight', ability: 'wis' },
  { id: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { id: 'investigation', name: 'Investigation', ability: 'int' },
  { id: 'medicine', name: 'Medicine', ability: 'wis' },
  { id: 'nature', name: 'Nature', ability: 'int' },
  { id: 'perception', name: 'Perception', ability: 'wis' },
  { id: 'performance', name: 'Performance', ability: 'cha' },
  { id: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { id: 'religion', name: 'Religion', ability: 'int' },
  { id: 'sleight-of-hand', name: 'Sleight of Hand', ability: 'dex' },
  { id: 'stealth', name: 'Stealth', ability: 'dex' },
  { id: 'survival', name: 'Survival', ability: 'wis' }
] as const

/** Just the ids, for validating a seed. */
export const SKILL_IDS = SKILLS.map((skill) => skill.id)

/** The skills that have a passive score printed on the sheet (10 + the skill's modifier). */
export const PASSIVE_SKILLS = ['perception', 'insight', 'investigation'] as const

export const ROLES = ['offense', 'control', 'support', 'utility'] as const
/** `long` = anything slower than an action, e.g. a 10-minute or 1-hour cast (see `Spell.castingNote`). */
export const CAST_TIMES = ['action', 'bonus', 'reaction', 'long'] as const
export const PAYMENT_KINDS = ['slot', 'free', 'charge', 'none'] as const
/** Where a reference trait comes from, in the order the Feats & traits page lists them. */
export const TRAIT_KINDS = ['oath', 'species', 'feat', 'homebrew'] as const
/** When a trait does anything: always, or on the action it takes, or when something happens (a hit, a cast). */
export const TRAIT_WHENS = ['passive', 'action', 'bonus', 'reaction', 'triggered'] as const
export const LOG_KINDS = [
  'seed',
  'cast',
  'slot-spend',
  'slot-restore',
  'new-turn',
  'drop-concentration',
  'prepare',
  'unprepare',
  'favorite',
  'unfavorite',
  'short-rest',
  'long-rest',
  'counter',
  'hp',
  'feature',
  'initiative',
  'inspiration-gain',
  'inspiration-use',
  'inspiration-die',
  'bless-gain',
  'bless-end',
  'bless-die',
  'heroic-gain',
  'heroic-use',
  'turn-step',
  'timer-end',
  'condition',
  'death-save',
  'death-save-carry',
  'score',
  'concentrate',
  'exhaustion'
] as const

/** The two tallies of a death saving throw (2024 rules: on a character's turn at 0 hit points, 10 or more is a success, less is a failure). */
export const DEATH_SAVE_KINDS = ['success', 'failure'] as const
export type DeathSaveKind = (typeof DEATH_SAVE_KINDS)[number]
/** Three of either ends it: three successes make the character stable, three failures kill them. */
export const DEATH_SAVE_LIMIT = 3

/** How many failures can be remembered from a fall: one short of death. */
export const REMEMBERED_FAILURES_LIMIT = DEATH_SAVE_LIMIT - 1

/** How many of each are marked. Only meaningful at 0 hit points: any hit point above that clears both. */
export interface DeathSaves {
  successes: number
  failures: number
}

export function emptyDeathSaves(): DeathSaves {
  return { successes: 0, failures: 0 }
}

/**
 * The 2024 conditions a player marks by hand, in the order they are listed. Exhaustion is not here: it is a level, not a switch
 * (`EXHAUSTION_MAX`, `domain/exhaustion.ts`). The words and rules for each are in `domain/conditions.ts`.
 */
export const CONDITIONS = [
  'blinded',
  'charmed',
  'deafened',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious'
] as const
export type ConditionId = (typeof CONDITIONS)[number]

/** Exhaustion runs from 0 (none) to 6, which kills (2024 rules). */
export const EXHAUSTION_MAX = 6

/** `concentration` when the player holds something the spell list does not name (an item's or a feature's effect). Not a spell id in the catalog. */
export const OTHER_CONCENTRATION = 'other'

/** The dial covers a d20 roll plus modifiers: a 1 is the lowest anyone acts, 25 is a generous ceiling. */
export const INITIATIVE_MIN = 1
export const INITIATIVE_MAX = 25

/** Bardic Inspiration die sizes, in the order a Bard grows through them (levels 1, 5, 10 and 15). */
export const INSPIRATION_DICE = [6, 8, 10, 12] as const
export type InspirationDie = (typeof INSPIRATION_DICE)[number]
export const DEFAULT_INSPIRATION_DIE: InspirationDie = 8

/** The die Bless adds to attack rolls and saving throws. A d4 by the rules; the larger ones are for a table that says otherwise. */
export const BLESS_DICE = [4, 6, 8] as const
export type BlessDie = (typeof BLESS_DICE)[number]
export const DEFAULT_BLESS_DIE: BlessDie = 4

/** What a player tracks by hand through a turn. `move` is "I moved", not a pool: speed is spent in pieces on both sides of the action. */
export const TURN_STEPS = ['action', 'move', 'bonus', 'reaction'] as const
export type TurnStep = (typeof TURN_STEPS)[number]

export interface TurnState {
  /**
   * A spell was cast this turn by expending a spell slot. The 2024 rules ("One Spell with a Spell Slot per Turn",
   * Basic Rules > Spells > Casting Time) say: "On a turn, you can expend only one spell slot to cast a spell", with the
   * example of a slotted Magic-action spell plus a slotted Bonus Action spell. It is NOT the 2014 bonus-action rule:
   * cantrips, free casts (e.g. Paladin's Smite) and item charges expend no slot, so they are unaffected.
   */
  slotSpellCast: boolean
  /** Any bonus action (a bonus-action spell or a feature like Lay On Hands) was used this turn: only one is allowed. */
  bonusActionSpent: boolean
  /**
   * The action was used: a spell or feature with an action casting time marks it, and the player marks it by hand for anything
   * else (weapon attacks have no button, so the Attack action is never marked for them).
   */
  actionSpent: boolean
  /** The player says they moved. Only ever set by hand. */
  moved: boolean
  /** The reaction was used since the turn began (2024: it comes back at the start of your turn, which is "New turn"). */
  reactionSpent: boolean
  castsSinceNewTurn: number
}

export function emptyTurn(): TurnState {
  return { slotSpellCast: false, bonusActionSpent: false, actionSpent: false, moved: false, reactionSpent: false, castsSinceNewTurn: 0 }
}

/** The one place these are written, so a unit table elsewhere cannot disagree. */
export const SECONDS_PER = { minute: 60, hour: 3600, day: 86_400 } as const

/** What one "New turn" subtracts from every running spell timer, until the player sets their own in Settings: one round of combat. */
export const DEFAULT_TURN_SECONDS = 6
export const TURN_SECONDS_MIN = 1
/** A day. A turn longer than that is a typo, and would make every timer end on the first tick. */
export const TURN_SECONDS_MAX = SECONDS_PER.day
/** How many spells can have a running timer at once (one per spell: casting it again restarts it). */
export const MAX_TIMERS = 50

/**
 * The countdown of one timed spell. Kept in seconds, not turns, so changing the turn length in Settings never rewrites a
 * running timer: "turns left" is worked out from the length in force when it is shown. Whether the spell needs concentration is
 * not stored; `settleTimers` reads it from the catalog.
 */
export interface SpellTimer {
  spellId: string
  /** Seconds left. A timer at 0 is removed, never kept. */
  remaining: number
  /** Seconds it started with, for the progress bar. */
  total: number
}

/** The URL hash that makes the page render the companion (second-screen) view instead of the sheet. `public/theme-boot.js` repeats it as a literal: change both. */
export const COMPANION_HASH = 'companion'
