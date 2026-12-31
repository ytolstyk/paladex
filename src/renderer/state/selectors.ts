import { DEFAULT_BLESS_DIE, DEFAULT_INSPIRATION_DIE, emptyDeathSaves, emptyScoreChanges, type ConditionId, type Overrides, type ScoreChanges } from '@shared/constants'
import type { PlayState } from '@shared/schema'
import { woundCount } from '@/domain/wounds'
import type { PaladexStore } from './playStore'

// Stable empty fallbacks: a selector must never return a fresh `{}` per call (zustand 5 would loop).
const NO_COUNTS: Readonly<Record<string, number>> = Object.freeze({})
const NO_CONDITIONS: readonly ConditionId[] = Object.freeze([])
const NO_SAVES: PlayState['deathSaves'] = Object.freeze(emptyDeathSaves())
const NOT_HELD: PlayState['inspiration'] = Object.freeze({ held: false, die: DEFAULT_INSPIRATION_DIE })

const NO_SCORE_CHANGES: ScoreChanges = Object.freeze(emptyScoreChanges())

/** The same object until a score changes. */
export const selectScoreChanges = (s: PaladexStore): ScoreChanges => s.play?.scoreChanges ?? NO_SCORE_CHANGES
export const selectSlotsUsed = (s: PaladexStore): Readonly<Record<string, number>> => s.play?.slotsUsed ?? NO_COUNTS
export const selectCounters = (s: PaladexStore): Readonly<Record<string, number>> => s.play?.counters ?? NO_COUNTS
export const selectConcentration = (s: PaladexStore): string | null => s.play?.concentration ?? null
export const selectInitiative = (s: PaladexStore): number | null => s.play?.initiative ?? null
const NO_BLESS: PlayState['bless'] = Object.freeze({ held: false, die: DEFAULT_BLESS_DIE })
export const selectBless = (s: PaladexStore): PlayState['bless'] => s.play?.bless ?? NO_BLESS
/** The same object until inspiration itself changes (actions spread the state, so untouched fields keep their identity). */
export const selectInspiration = (s: PaladexStore): PlayState['inspiration'] => s.play?.inspiration ?? NOT_HELD
/** Whether Heroic Inspiration is held. */
export const selectHeroicInspiration = (s: PaladexStore): boolean => s.play?.heroicInspiration ?? false
const NO_BUFFS: PlayState['buffs'] = []
export const selectBuffs = (s: PaladexStore): PlayState['buffs'] => s.play?.buffs ?? NO_BUFFS
export const selectExhaustion = (s: PaladexStore): number => s.play?.exhaustion ?? 0
const NO_OVERRIDES: Overrides = Object.freeze({})
const NO_SOURCES: Partial<Record<ConditionId, string>> = Object.freeze({})
export const selectOverrides = (s: PaladexStore): Overrides => s.play?.overrides ?? NO_OVERRIDES
export const selectConditionSources = (s: PaladexStore): Partial<Record<ConditionId, string>> => s.play?.conditionSources ?? NO_SOURCES

/** The same array until conditions themselves change. */
export const selectConditions = (s: PaladexStore): readonly ConditionId[] => s.play?.conditions ?? NO_CONDITIONS
/** The same object until the tallies themselves change. */
export const selectDeathSaves = (s: PaladexStore): PlayState['deathSaves'] => s.play?.deathSaves ?? NO_SAVES
export const selectRememberedFailures = (s: PaladexStore): number => s.play?.rememberedFailures ?? 0
export const selectCarryDeathFailures = (s: PaladexStore): boolean => s.play?.carryDeathFailures ?? false
/** How many blood and scratch marks the window carries (`domain/wounds.ts`): a number, so the layer redraws only when a mark joins or leaves. */
export const selectWoundCount = (s: PaladexStore): number => (s.play ? woundCount(s.play.vitals.hp, s.play.vitals.hpMax) : 0)
/** Hit points, or null before the sheet loads; a number so the selector is cheap to compare. */
export const selectHp = (s: PaladexStore): number | null => s.play?.vitals.hp ?? null
