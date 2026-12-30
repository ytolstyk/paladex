import { describe, expect, it } from 'vitest'
import { seed } from '../data/character'
import { createCatalog } from './catalog'
import { buildFindIndex, searchFinder, TEXT_RESULT_CAP, type FindGroup, type FindGroupId } from './finder'
import { findKey } from './findKeys'
import { modifiersOf } from './modifiers'
import { scoredCharacter } from './scores'
import { freshState } from './testing'

const catalog = createCatalog(seed)

function find(query: string, change: Partial<ReturnType<typeof freshState>> = {}): FindGroup[] {
  const play = { ...freshState(catalog), ...change }
  const character = scoredCharacter(catalog.character, play.scoreChanges)
  return searchFinder(catalog, buildFindIndex({ catalog, character, mods: modifiersOf(character, play), play }), query)
}
const titles = (groups: FindGroup[], id: FindGroupId): string[] => groups.find((g) => g.id === id)?.entries.map((e) => e.title) ?? []

const SAVES = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'].map((a) => `${a} saving throw`)

describe('searchFinder', () => {
  it('puts your own Wisdom save first for "wisdom save", apart from the spells that force one', () => {
    const groups = find('wisdom save')
    expect(groups[0]?.id).toBe('yours')
    expect(titles(groups, 'yours')).toEqual(['Wisdom saving throw'])
    expect(groups[0]?.entries[0]?.value).toMatch(/^[+-]\d+$/)
    const forced = groups.find((g) => g.id === 'forced')?.entries ?? []
    expect(forced.length).toBeGreaterThan(0)
    expect(forced.every((e) => e.value?.includes('WIS save'))).toBe(true)
  })

  it('lists all six saves and the death save for "saving throws"', () => {
    expect(titles(find('saving throws'), 'yours')).toEqual([...SAVES, 'Death saving throw'])
  })

  it('lists everything of yours driven by Wisdom', () => {
    expect(titles(find('wisdom'), 'yours')).toEqual([
      'Wisdom',
      'Wisdom saving throw',
      'Animal Handling',
      'Insight',
      'Medicine',
      'Perception',
      'Survival',
      'Passive Perception',
      'Passive Insight'
    ])
  })

  it('reads three letters of an ability as that ability, not as a prefix', () => {
    const groups = find('str')
    expect(titles(groups, 'yours')).toEqual(['Strength', 'Strength saving throw', 'Athletics'])
    expect(titles(groups, 'sheet')).toEqual(['Unarmed Strike', 'Grapple / Shove DC'])
    expect(groups.some((g) => g.id === 'text')).toBe(false)
  })

  it('takes a short name as a whole word, so "ac" is Armor Class and not Acrobatics', () => {
    expect(find('ac')[0]?.entries.map((e) => e.title)).toEqual(['Armor Class'])
  })

  it('gives the initiative modifier, not only what the dial is set to', () => {
    const hit = find('initiative')[0]?.entries[0]
    expect(hit?.value).toMatch(/^[+-]\d+$/)
    expect(hit?.note).toBe('Not set')
  })

  it('finds a spell by name, unprepared ones too, and says which card to reveal', () => {
    for (const spell of catalog.spells) {
      const hit = find(spell.name).find((g) => g.id === 'things')?.entries.find((e) => e.id === spell.id)
      expect(hit?.target).toEqual({ key: spell.id, tab: 'spells', reveal: spell.id })
    }
  })

  it('caps the matches from the full text and counts the rest', () => {
    const text = find('creature').find((g) => g.id === 'text')
    expect(text?.entries).toHaveLength(TEXT_RESULT_CAP)
    expect(text?.more).toBeGreaterThan(0)
  })

  it('offers the saves and the key numbers before anything is typed', () => {
    const groups = find('')
    expect(titles(groups, 'yours')).toEqual(SAVES)
    expect(titles(groups, 'sheet')).toEqual(['Spell attack', 'Spell save DC', 'Armor Class'])
  })

  it('sends a death save and a condition to something that is drawn', () => {
    const up = find('death saving')[0]?.entries[0]
    expect(up?.target.key).toBe(findKey.vital('hp'))
    expect(find('prone', { conditions: [] })[0]?.entries[0]?.target.key).toBe(findKey.panel('conditions'))
    expect(find('prone', { conditions: ['prone'] })[0]?.entries[0]?.target.key).toBe(findKey.condition('prone'))
  })
})
