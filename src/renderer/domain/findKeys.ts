// A leaf on purpose: every panel imports it, and must not pull in the finder's index with it.
import type { AbilityId } from '@shared/types'

/** The one spelling of every `data-find` key, used by the index and by the components that carry them. Cards use their catalog id. */
export const findKey = {
  ability: (id: AbilityId) => `ability:${id}`,
  save: (id: AbilityId) => `save:${id}`,
  skill: (id: string) => `skill:${id}`,
  passive: (id: string) => `passive:${id}`,
  number: (id: 'spellAttack' | 'spellDc' | 'unarmed' | 'grapple' | 'speed') => `num:${id}`,
  vital: (id: 'hp' | 'ac' | 'proficiency' | 'heroic') => `vital:${id}`,
  panel: (id: 'initiative' | 'bardic' | 'bless' | 'turn' | 'timers' | 'deathsaves' | 'conditions' | 'exhaustion' | 'effects' | 'overrides' | 'items') => `panel:${id}`,
  concentration: () => 'turn:concentration',
  turnStep: (step: string) => `turn:${step}`,
  slot: (level: number) => `slot:${level}`,
  counter: (id: string) => `counter:${id}`,
  condition: (id: string) => `condition:${id}`
}
