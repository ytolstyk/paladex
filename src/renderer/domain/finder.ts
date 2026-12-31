// Relative: kept loadable without the Vite aliases, like the other rule files.
import { ABILITIES, ABILITY_NAMES, CONDITIONS, TURN_STEPS } from '../../shared/constants'
import type { PlayState } from '@shared/schema'
import type { AbilityId, Feature, ScoredCharacter, Spell } from '@shared/types'
import { unarmedStrike, weaponAttack } from './attacks'
import { buffName, modsText } from './buffs'
import type { Catalog } from './catalog'
import { CONDITION_INFO } from './conditions'
import { usesLeft } from './cost'
import { deathStatus } from './deathSaves'
import { plural } from './describe'
import { signed, withSaveDc } from './derived'
import { LEVEL_CHIP, TURN_STEP_LABEL } from './labels'
import { auraBonus, initiativeTotal, saveTag, saveTagText, spellNumbers, sum, type Modifiers } from './modifiers'
import { isInDefaultView } from './prepared'
import { findKey } from './findKeys'
import { healingFormula } from './healingItems'
import { featureMatches, normalize, searchTokens, spellMatches, traitMatches } from './search'
import { slotsRemaining } from './slots'
import { buildStats } from './stats'
import type { StageTab } from './tabs'
import { TURN_STEP_FLAG } from './turn'

/**
 * "Find anything": one list of everything on the sheet that can be looked up, with its number as it stands, and where it is drawn.
 * Pure; `components/Finder.tsx` shows it and `hooks/useFlash.ts` goes to it.
 */

/** Where a result is drawn. `key` is the `data-find` attribute of the element to flash. */
export interface FindTarget {
  key: string
  /** The stage tab to switch to; absent for the banner and the rails, which are always there. */
  tab?: StageTab
  /** A card that the current filters may be hiding: the stage pins it if so, leaving the filters alone. */
  reveal?: string
}

/** `yours` = your abilities, saves and skills; `sheet` = every other number and panel; `things` = spells, features, weapons and traits. */
export type FindSection = 'yours' | 'sheet' | 'things'

export interface FindEntry {
  /** Unique: the list key. It is the target's key unless several entries share a target; for a `things` entry it is the catalog id. */
  id: string
  target: FindTarget
  section: FindSection
  title: string
  context: string
  value?: string
  /** What the number leaves out or what changes it. */
  note?: string
  words: readonly string[]
  /** The words of the save a spell or feature forces: matched apart from its name, so it is never read as your own save. */
  forcedSave?: readonly string[]
}

export type FindGroupId = 'yours' | 'sheet' | 'things' | 'forced' | 'text'

export interface FindGroup {
  id: FindGroupId
  title: string
  entries: FindEntry[]
  /** Text matches left out of a capped group. */
  more: number
}

const GROUP_TITLE: Record<FindGroupId, string> = {
  yours: 'Your saves & abilities',
  sheet: 'Your sheet',
  things: 'Spells, features, weapons & traits',
  forced: 'Spells & features that force a save',
  text: 'Mentioned in the text'
}

/** A query this short is inside too many words to search full text with. */
export const TEXT_QUERY_MIN = 3
export const TEXT_RESULT_CAP = 8

const ABBREVIATIONS: ReadonlySet<string> = new Set(ABILITIES)
/** Short names that start longer words ("ac" starts "Acrobatics"), so they only match as they stand. */
const WHOLE_WORDS: ReadonlySet<string> = new Set([...ABILITIES, 'ac', 'hp'])

export function findWords(text: string): string[] {
  return normalize(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** Every token starts some word, except the `WHOLE_WORDS`: or "str" would find "Unarmed Strike". */
function wordsMatch(words: readonly string[], tokens: readonly string[]): boolean {
  return tokens.every((token) => (WHOLE_WORDS.has(token) ? words.includes(token) : words.some((word) => word.startsWith(token))))
}

const abilityWords = (id: AbilityId): string => `${id} ${ABILITY_NAMES[id]}`
const SAVE_WORDS = 'save saves saving throw throws'
const MOD_WORDS = 'modifier mod bonus'

/** "WIS save" also answers to "wisdom saving throw". Tags that force no save give nothing. */
function forcedSaveWords(tag: string | undefined): string[] | undefined {
  if (!tag) return undefined
  const words = findWords(tag)
  if (!words.includes('save')) return undefined
  const abilities = ABILITIES.filter((id) => words.includes(id))
  return findWords(`${words.join(' ')} ${abilities.map(abilityWords).join(' ')} ${SAVE_WORDS}`)
}

export interface FindContext {
  catalog: Catalog
  character: ScoredCharacter
  mods: Modifiers
  play: PlayState
}

type EntryInput = Omit<FindEntry, 'words' | 'id'> & { id?: string; search: string }

function entry({ search, id, ...rest }: EntryInput): FindEntry {
  return { id: id ?? rest.target.key, ...rest, words: findWords(`${rest.title} ${search}`) }
}

function statEntries({ character, mods, play }: FindContext): FindEntry[] {
  const stats = buildStats(character, mods)
  const bless = play.bless.held ? `Bless: add 1d${play.bless.die}` : ''
  const note = (...parts: (string | null | undefined | false)[]): { note?: string } => {
    const text = parts.filter(Boolean).join(' · ')
    return text ? { note: text } : {}
  }
  const abilities = stats.abilities.map((a) =>
    entry({
      target: { key: findKey.ability(a.id), tab: 'stats' },
      section: 'yours',
      title: a.name,
      context: 'Ability modifier',
      value: signed(a.modifier),
      note: `Score ${a.score}`,
      search: `${abilityWords(a.id)} ability attribute stat score check ${MOD_WORDS}`
    })
  )
  const saves = stats.abilities.map((a) => {
    const tag = saveTag(a.id, play.conditions)
    return entry({
      target: { key: findKey.save(a.id), tab: 'stats' },
      section: 'yours',
      title: `${a.name} saving throw`,
      context: a.save.proficient ? 'Proficient' : 'Not proficient',
      value: signed(a.save.modifier),
      ...note(tag && saveTagText(tag), bless),
      search: `${abilityWords(a.id)} ${SAVE_WORDS} ${MOD_WORDS}`
    })
  })
  const dying = deathStatus(play.vitals.hp, play.deathSaves) !== 'up'
  const death = entry({
    id: 'death-save',
    target: { key: dying ? findKey.panel('deathsaves') : findKey.vital('hp') },
    section: 'yours',
    title: 'Death saving throw',
    context: dying ? `${plural(play.deathSaves.successes, 'success', 'successes')}, ${plural(play.deathSaves.failures, 'failure', 'failures')}` : 'Rolled at 0 hit points',
    value: signed(sum(mods.deathSave)),
    ...note(bless),
    search: `${SAVE_WORDS} ${MOD_WORDS}`
  })
  const skills = stats.skills.map((s) =>
    entry({
      target: { key: findKey.skill(s.id), tab: 'stats' },
      section: 'yours',
      title: s.name,
      context: `${s.ability.toUpperCase()} skill${s.proficiency ? `, ${s.proficiency}` : ''}`,
      value: signed(s.modifier),
      search: `${abilityWords(s.ability)} skill check ${MOD_WORDS}`
    })
  )
  const passives = stats.passives.map((p) => {
    const ability = stats.skills.find((s) => s.id === p.id)?.ability
    return entry({
      target: { key: findKey.passive(p.id), tab: 'stats' },
      section: 'yours',
      title: `Passive ${p.name}`,
      context: 'Passive score',
      value: String(p.value),
      search: ability ? abilityWords(ability) : ''
    })
  })
  return [...abilities, ...saves, death, ...skills, ...passives]
}

function combatEntries({ catalog, character, mods, play }: FindContext): FindEntry[] {
  const { dc, attack } = spellNumbers(character, mods)
  const unarmed = unarmedStrike(character, mods)
  const casting = abilityWords(character.spellcastingAbility)
  const num = (key: Parameters<typeof findKey.number>[0], title: string, value: string, search: string, context = 'Stats tab'): FindEntry =>
    entry({ target: { key: findKey.number(key), tab: 'stats' }, section: 'sheet', title, context, value, search })
  const vital = (key: Parameters<typeof findKey.vital>[0], title: string, value: string, search: string): FindEntry =>
    entry({ target: { key: findKey.vital(key) }, section: 'sheet', title, context: 'Top bar', value, search })
  const { hp, hpMax, tempHp, ac } = play.vitals
  const aura = auraBonus(character, play)

  return [
    num('spellAttack', 'Spell attack', signed(attack), `${casting} ${MOD_WORDS}`),
    num('spellDc', 'Spell save DC', String(dc), `${casting} difficulty class`),
    num('unarmed', 'Unarmed Strike', signed(unarmed.toHit), `${abilityWords('str')} attack to hit damage ${MOD_WORDS}`, `${unarmed.flatDamage} ${unarmed.damageType} damage`),
    num('grapple', 'Grapple / Shove DC', String(unarmed.grappleShoveDc), `${abilityWords('str')} difficulty class`),
    num('speed', 'Speed', `${mods.speed.total} ft`, 'walk walking movement', mods.speed.stoppedBy ?? 'Stats tab'),
    vital('ac', 'Armor Class', String(ac), 'ac armour defense'),
    vital('hp', 'Hit points', `${hp} of ${hpMax}${tempHp ? ` +${tempHp}` : ''}`, 'hp health temporary temp'),
    entry({ target: { key: findKey.panel('overrides'), tab: 'stats' }, section: 'sheet', title: 'Set your own numbers', context: 'Stats tab', search: 'override custom' }),
    vital('proficiency', 'Proficiency bonus', signed(character.proficiencyBonus), MOD_WORDS),
    vital('heroic', 'Heroic Inspiration', play.heroicInspiration ? 'held' : 'none', ''),
    entry({ target: { key: findKey.panel('initiative') }, section: 'sheet', title: 'Initiative', context: 'Modifier to the roll', value: signed(initiativeTotal(character, mods)), note: play.initiative === null ? 'Not set' : `Set to ${play.initiative}`, search: `turn order ${abilityWords('dex')} ${MOD_WORDS}` }),
    entry({ target: { key: findKey.panel('bardic') }, section: 'sheet', title: 'Bardic Inspiration', context: 'On you', value: play.inspiration.held ? `d${play.inspiration.die}` : 'none', search: 'bard die' }),
    ...(aura > 0
      ? [entry({ id: 'aura', target: { key: findKey.panel('effects') }, section: 'sheet', title: 'Aura of Protection', context: 'Effects', value: signed(aura), search: `${SAVE_WORDS} ${abilityWords('cha')}` })]
      : []),
    entry({ target: { key: findKey.panel('bless') }, section: 'sheet', title: 'Bless', context: 'Your turn', value: play.bless.held ? `d${play.bless.die}` : 'not on you', search: 'die attacks saves' }),
    entry({ target: { key: findKey.panel('items') }, section: 'sheet', title: 'Potions & items', context: 'On you', value: String(play.healingItems.reduce((n, item) => n + item.count, 0)), search: 'healing potion heal' }),
    ...play.healingItems.map((item) =>
      entry({ id: `item:${item.id}`, target: { key: findKey.panel('items') }, section: 'sheet', title: item.name, context: 'Potions & items', value: `${item.count} × ${healingFormula(item)}`, search: 'healing potion heal' })
    ),
    ...catalog.slotCapacity.map((total, i) =>
      entry({
        target: { key: findKey.slot(i + 1) },
        section: 'sheet',
        title: `Level ${i + 1} spell slots`,
        context: 'Your turn',
        value: `${slotsRemaining(catalog.slotCapacity, play.slotsUsed, i + 1)} of ${total}`,
        search: `spell slot ${LEVEL_CHIP[i + 1] ?? ''}`
      })
    ),
    ...catalog.counters.map((c) =>
      entry({ target: { key: findKey.counter(c.id) }, section: 'sheet', title: c.label, context: 'Resources', value: `${usesLeft(c, play.counters)} of ${c.max}`, search: 'resource uses' })
    )
  ]
}

function stateEntries({ catalog, play }: FindContext): FindEntry[] {
  const turnEntry = entry({
    id: 'turn',
    target: { key: findKey.panel('turn') },
    section: 'sheet',
    title: 'This turn',
    context: 'Your turn',
    value: plural(play.turn.castsSinceNewTurn, 'cast', 'casts'),
    search: 'new turn'
  })
  const steps = TURN_STEPS.map((step) =>
    entry({
      target: { key: findKey.turnStep(step) },
      section: 'sheet',
      title: TURN_STEP_LABEL[step].name,
      context: 'This turn',
      value: TURN_STEP_LABEL[step].short[play.turn[TURN_STEP_FLAG[step]] ? 'on' : 'off'],
      search: 'turn'
    })
  )
  const conditionsPanel = findKey.panel('conditions')
  const conditions = CONDITIONS.map((id) => {
    const active = play.conditions.includes(id)
    const source = play.conditionSources[id] ?? ''
    return entry({
      id: findKey.condition(id),
      target: { key: active ? findKey.condition(id) : conditionsPanel },
      section: 'sheet',
      title: CONDITION_INFO[id].name,
      context: 'Condition',
      value: active ? `on you${source ? `, from ${source}` : ''}` : 'not on you',
      note: CONDITION_INFO[id].summary,
      search: `condition ${source}`
    })
  })
  return [
    turnEntry,
    ...steps,
    entry({
      target: { key: findKey.concentration() },
      section: 'sheet',
      title: 'Concentration',
      context: 'This turn',
      value: play.concentration ? catalog.nameOf(play.concentration) : 'none',
      search: 'concentrating'
    }),
    ...play.timers.map((t) =>
      entry({
        id: `timer:${t.spellId}`,
        target: { key: findKey.panel('timers') },
        section: 'sheet',
        title: `${catalog.nameOf(t.spellId)} timer`,
        context: 'Spell timers',
        search: 'duration'
      })
    ),
    entry({ target: { key: conditionsPanel }, section: 'sheet', title: 'Conditions', context: 'On you', value: play.conditions.length ? `${play.conditions.length} on you` : 'none', search: 'status' }),
    ...conditions,
    entry({ target: { key: findKey.panel('exhaustion') }, section: 'sheet', title: 'Exhaustion', context: 'Conditions', value: `level ${play.exhaustion}`, search: 'condition tired' }),
    entry({ target: { key: findKey.panel('effects') }, section: 'sheet', title: 'Effects on you', context: 'On you', value: String(play.buffs.length + play.scoreChanges.effects.length), search: 'buff buffs curse' }),
    ...play.buffs.map((buff) =>
      entry({
        id: `buff:${buff.id}`,
        target: { key: findKey.panel('effects') },
        section: 'sheet',
        title: buffName(buff),
        context: 'Effect on you',
        value: modsText(buff.mods),
        search: 'effect buff'
      })
    )
  ]
}

function spellEntry(spell: Spell, play: PlayState): FindEntry {
  const forcedSave = forcedSaveWords(spell.tag)
  const level = spell.level === 0 ? 'Cantrip' : `${LEVEL_CHIP[spell.level]} level`
  return {
    ...entry({
      target: { key: spell.id, tab: 'spells', reveal: spell.id },
      section: 'things',
      title: spell.name,
      context: `${level} spell${isInDefaultView(play, spell) ? '' : ', not prepared'}`,
      ...(spell.tag ? { value: spell.tag } : {}),
      search: ''
    }),
    ...(forcedSave ? { forcedSave } : {})
  }
}

function featureEntry(raw: Feature, { catalog, character, mods, play }: FindContext): FindEntry {
  const feature = withSaveDc(raw, character, sum(mods.spellDc))
  const forcedSave = forcedSaveWords(feature.tag)
  const counter = catalog.counterById(feature.counterId)
  return {
    ...entry({
      target: { key: feature.id, tab: 'spells', reveal: feature.id },
      section: 'things',
      title: feature.name,
      context: counter ? `Class feature, ${usesLeft(counter, play.counters)} of ${counter.max} left` : 'Class feature',
      ...(feature.tag ? { value: feature.tag } : {}),
      search: ''
    }),
    ...(forcedSave ? { forcedSave } : {})
  }
}

function thingEntries(context: FindContext): FindEntry[] {
  const { catalog, character, mods, play } = context
  return [
    ...catalog.spells.map((spell) => spellEntry(spell, play)),
    ...catalog.features.map((feature) => featureEntry(feature, context)),
    ...catalog.weapons.map((weapon) => {
      const attack = weaponAttack(weapon, character, mods)
      return entry({
        target: { key: weapon.id, tab: 'attacks' },
        section: 'things',
        title: weapon.name,
        context: `Weapon, ${attack.damage} ${attack.damageType}`,
        value: `${signed(attack.toHit)} to hit`,
        search: `weapon attack ${weapon.baseType} ${abilityWords(attack.ability)}`
      })
    }),
    ...catalog.traits.map((trait) =>
      entry({ target: { key: trait.id, tab: 'traits', reveal: trait.id }, section: 'things', title: trait.name, context: trait.origin, search: '' })
    )
  ]
}

export function buildFindIndex(context: FindContext): FindEntry[] {
  return [...statEntries(context), ...combatEntries(context), ...stateEntries(context), ...thingEntries(context)]
}

function mentions(catalog: Catalog, id: string, tokens: readonly string[]): boolean {
  const spell = catalog.spellById(id)
  if (spell) return spellMatches(spell, tokens)
  const feature = catalog.featureById(id)
  if (feature) return featureMatches(feature, tokens)
  const trait = catalog.traitById(id)
  return trait ? traitMatches(trait, tokens) : false
}

/** What an empty box offers: the numbers most often asked for at the table. */
function suggestions(index: readonly FindEntry[]): FindGroup[] {
  const wanted = new Set([...ABILITIES.map(findKey.save), findKey.vital('ac'), findKey.number('spellDc'), findKey.number('spellAttack')])
  return toGroups({ yours: index.filter((e) => e.section === 'yours' && wanted.has(e.id)), sheet: index.filter((e) => e.section === 'sheet' && wanted.has(e.id)) })
}

const GROUP_ORDER: readonly FindGroupId[] = ['yours', 'sheet', 'things', 'forced', 'text']

function toGroups(found: Partial<Record<FindGroupId, FindEntry[]>>, more = 0): FindGroup[] {
  return GROUP_ORDER.flatMap((id) => {
    const entries = found[id] ?? []
    return entries.length > 0 ? [{ id, title: GROUP_TITLE[id], entries, more: id === 'text' ? more : 0 }] : []
  })
}

/** Grouped in a fixed order: your own numbers always come before spells that merely share a word. */
export function searchFinder(catalog: Catalog, index: readonly FindEntry[], query: string): FindGroup[] {
  const tokens = findWords(query)
  if (tokens.length === 0) return suggestions(index)

  const found: Record<FindGroupId, FindEntry[]> = { yours: [], sheet: [], things: [], forced: [], text: [] }
  const textTokens = searchTokens(query)
  const searchText = textTokens.join(' ').length >= TEXT_QUERY_MIN && !tokens.every((t) => ABBREVIATIONS.has(t))
  for (const item of index) {
    if (wordsMatch(item.words, tokens)) found[item.section].push(item)
    else if (item.forcedSave && wordsMatch(item.forcedSave, tokens)) found.forced.push(item)
    else if (searchText && item.section === 'things' && mentions(catalog, item.id, textTokens)) found.text.push(item)
  }
  const more = Math.max(0, found.text.length - TEXT_RESULT_CAP)
  return toGroups({ ...found, text: found.text.slice(0, TEXT_RESULT_CAP) }, more)
}
