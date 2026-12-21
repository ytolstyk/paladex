// Shared by the score tests only. Not imported by app code.
import type { ScoreEffect } from '@shared/constants'
import type { AbilitySet } from '@shared/types'
import type { Catalog } from './catalog'
import type { Call } from './steps'
import { layOnHands, testCatalog } from './testing'

export const amulet: AbilitySet = { ability: 'con', value: 19, source: 'Amulet of Health' }

export function effect(over: Partial<ScoreEffect> = {}): ScoreEffect {
  return { id: 'e', ability: 'con', kind: 'reduce', value: 1, label: '', until: '', endsOn: null, ...over }
}

/** A level 5 character whose sheet maximum is 52 with its items on. */
export const catalogWith = ({ sets, baseCon }: { sets: AbilitySet[]; baseCon: number }): Catalog =>
  testCatalog([], [layOnHands], [], [], { baseAbilities: { str: 16, dex: 11, con: baseCon, int: 10, wis: 14, cha: 15 }, abilitySets: sets })

export const actionsFor = (calls: Call[]): { call: Call; t: number }[] => calls.map((call, i) => ({ call, t: (i + 1) * 10_000 }))
