import type { TraitKind, TraitWhen } from '../../src/shared/types'

/**
 * Hand-written classification for the feats, Oath features and species traits shown on the Feats & traits page.
 * The full text always comes from the sheet; this file owns which sheet entries are shown, when each one does anything, a
 * one-line paraphrase, and the spells and tiles each one points at. It is an allowlist: a sheet entry that is neither listed
 * here nor in `IGNORED_FEATS` / `IGNORED_RACIAL_TRAITS` makes the importer warn, so a new feat is never lost silently.
 *
 * Summaries say nothing that a level-up changes (dice, DCs, uses): the sheet text and the tiles carry the numbers.
 */
export interface TraitOverlay {
  name: string
  kind: TraitKind
  /** Where the entry is on the sheet. `action` is a custom or homebrew action; `class-option` is a Paladin option such as a Fighting Style. */
  sheet: 'subclass' | 'racial-trait' | 'feat' | 'class-option' | 'action'
  /** Read the text from this species option instead (the chosen dragon's Breath Weapon, not the generic one). */
  textFromRaceOption?: string
  /** Keep only the first N lines of the sheet's text (a rules table that adds nothing at the table is cut off). */
  keepLines?: number
  /** A line the importer adds under the sheet's text, from what the sheet chose elsewhere (see `TRAIT_EXTRAS` in normalize.ts). */
  extra?: 'chosen-masteries' | 'species-languages'
  /** Shown for a feat; an Oath feature or species trait derives its origin from the sheet. */
  origin?: string
  when: TraitWhen
  summary: string
  /** Spell and feature ids this one grants or works with. The importer fails if one does not exist. */
  related?: string[]
}

const HOMEBREW = 'DM homebrew'

export const TRAIT_OVERLAYS: TraitOverlay[] = [
  // ── Oath of Vengeance. Features above the character's level are skipped by the importer, so a level-up only needs a re-seed.
  {
    name: 'Oath of Vengeance Spells',
    kind: 'oath',
    sheet: 'subclass',
    when: 'passive',
    summary: 'Bane, Hunter’s Mark, Hold Person and Misty Step are always prepared and do not count against your limit. More follow at levels 9, 13 and 17.',
    related: ['spell:bane', 'spell:hunters-mark', 'spell:hold-person', 'spell:misty-step']
  },
  {
    name: 'Vow of Enmity',
    kind: 'oath',
    sheet: 'subclass',
    when: 'triggered',
    summary: 'With the Attack action, spend a Channel Divinity use to gain Advantage against one creature for a minute. The vow moves to a new target if the first drops.',
    related: ['feature:vow-of-enmity']
  },
  {
    name: 'Relentless Avenger',
    kind: 'oath',
    sheet: 'subclass',
    when: 'reaction',
    summary: 'When an Opportunity Attack hits, the target’s Speed becomes 0 for the turn, then you move up to half your Speed without provoking.'
  },
  {
    name: 'Soul of Vengeance',
    kind: 'oath',
    sheet: 'subclass',
    when: 'reaction',
    summary: 'When a creature under your Vow of Enmity attacks (hit or miss), use your Reaction to make a melee attack against it.',
    related: ['feature:vow-of-enmity']
  },
  {
    name: 'Avenging Angel',
    kind: 'oath',
    sheet: 'subclass',
    when: 'bonus',
    summary: 'For 10 minutes you fly and frighten enemies that start their turn in your Aura of Protection. Recharges on a long rest or a 5th-level slot.'
  },

  // ── Species. The sheet says Dragonborn with a Black Dragon ancestor, so the breath, resistance and ancestry are acid.
  {
    name: 'Draconic Ancestry',
    kind: 'species',
    sheet: 'racial-trait',
    textFromRaceOption: 'Black Dragon',
    when: 'passive',
    summary: 'Your dragon ancestor is Black, so your Breath Weapon and your damage resistance are acid.'
  },
  {
    name: 'Breath Weapon',
    kind: 'species',
    sheet: 'racial-trait',
    textFromRaceOption: 'Breath Weapon (Acid)',
    when: 'action',
    summary: 'Replace one attack with a cone or line of acid. Dexterity save for half. You can do it as many times as your proficiency bonus before a long rest.',
    related: ['feature:breath-weapon']
  },
  {
    name: 'Damage Resistance',
    kind: 'species',
    sheet: 'racial-trait',
    textFromRaceOption: 'Draconic Resistance (Acid)',
    when: 'passive',
    summary: 'You take half damage from acid.'
  },
  {
    name: 'Darkvision',
    kind: 'species',
    sheet: 'racial-trait',
    when: 'passive',
    summary: 'You see in dim light as if it were bright, and in darkness as if it were dim, out to 60 feet.'
  },
  {
    name: 'Draconic Flight',
    kind: 'species',
    sheet: 'racial-trait',
    when: 'bonus',
    summary: 'Once per long rest, spectral wings give you a Fly Speed equal to your Speed for 10 minutes.',
    related: ['feature:draconic-flight']
  },
  {
    name: 'Languages',
    kind: 'species',
    sheet: 'racial-trait',
    keepLines: 1, // the sheet appends the whole Standard Languages table
    extra: 'species-languages',
    when: 'passive',
    summary: 'You speak, read and write Common, Draconic and Orc.'
  },

  // ── Feats. Fighting Style is chosen at level 2; the other three are on the sheet's feat list.
  {
    name: 'Savage Attacker',
    kind: 'feat',
    sheet: 'feat',
    origin: 'Origin feat (Soldier background)',
    when: 'triggered',
    summary: 'Once per turn, when you hit with a weapon, roll its damage dice twice and use either result.'
  },
  {
    name: 'Blessed Warrior',
    kind: 'feat',
    sheet: 'class-option',
    origin: 'Fighting Style (Paladin level 2)',
    when: 'passive',
    summary: 'Two Cleric cantrips count as Paladin spells for you, cast with Charisma. You can swap one each time you gain a Paladin level.',
    related: ['spell:resistance', 'spell:mending']
  },
  {
    name: 'Weapon Mastery',
    kind: 'feat',
    sheet: 'feat',
    extra: 'chosen-masteries',
    origin: 'Paladin level 1',
    when: 'passive',
    summary: 'Use the mastery property of two kinds of weapon you are proficient with. You can change the kinds after a long rest.'
  },
  {
    name: 'Dark Bargain',
    kind: 'feat',
    sheet: 'feat',
    origin: HOMEBREW,
    when: 'passive',
    summary: 'A bargain taken at the GM’s discretion; the GM decides what it does.'
  }
  // No table homebrew: the sheet's Death Coil, Circle Spell and Undead Steed: Ghostly Stride actions are not used at this table. Do not add them.
]

/** Feats on the sheet that carry nothing to look up: their scores are already in the ability numbers. */
export const IGNORED_FEATS = ['Ability Score Improvement', 'Soldier Ability Score Improvements']

/** Species traits that are a number the sheet already shows (size, speed, creature type) or a one-time choice. */
export const IGNORED_RACIAL_TRAITS = ['Creature Type', 'Size', 'Speed', 'Ability Score Increases']
