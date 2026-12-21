import { DEATH_SAVE_LIMIT, emptyDeathSaves, REMEMBERED_FAILURES_LIMIT, type DeathSaveKind, type DeathSaves } from '@shared/constants'
import type { PlayState } from '@shared/schema'
import { plural } from './describe'

/**
 * Death saving throws (2024 rules). Pure and React-free: the tracker, the companion and `adjustHp` all read these.
 *
 * What is modelled: the two tallies, the damage rules that move them by themselves (damage at 0 hit points is a failure, damage
 * that is at least the hit point maximum past 0 is instant death), clearing them when hit points come back, and one table ruling
 * on top of the rules: the failures of one fall counting again at the next (`PlayState.carryDeathFailures`). The tally only exists
 * at 0 hit points. What outlives it is `PlayState.rememberedFailures`: written whenever a failure is marked or taken back (not when
 * becoming stable resets the tally), forgotten on a long rest or a death, and read only when a new tally starts and the switch is on
 * (`carriedFailures`). So switching it on after getting up loses nothing; switching it on during a fall does not add to that fall's tally. What is not: the
 * roll itself (the player rolls at the table and marks the result) and Unconscious (a condition, set by hand like the rest).
 */

export type DeathStatus = 'up' | 'dying' | 'stable' | 'dead'

export const DEATH_STATUS_LABEL: Record<Exclude<DeathStatus, 'up'>, string> = {
  dying: 'Dying',
  stable: 'Stable',
  dead: 'Dead'
}

/** Failures win a tie: a character with three of each is dead, not stable. Above 0 hit points there is nothing to track. */
export function deathStatus(hp: number, saves: DeathSaves): DeathStatus {
  if (hp > 0) return 'up'
  if (saves.failures >= DEATH_SAVE_LIMIT) return 'dead'
  if (saves.successes >= DEATH_SAVE_LIMIT) return 'stable'
  return 'dying'
}

/** What each seal in a row is stamped with until it is marked (one per `DEATH_SAVE_LIMIT`: a test keeps the two together). */
export const PIP_NUMERALS: readonly string[] = ['I', 'II', 'III']

export const tallyOf = (saves: DeathSaves, kind: DeathSaveKind): number => (kind === 'success' ? saves.successes : saves.failures)

export const withTally = (saves: DeathSaves, kind: DeathSaveKind, count: number): DeathSaves =>
  kind === 'success' ? { ...saves, successes: count } : { ...saves, failures: count }

/** The memory of a tally's failures. A death takes everything with it, so a revived character starts clean. */
export const toRemember = (failures: number): number => (failures <= REMEMBERED_FAILURES_LIMIT ? failures : 0)

/** The failures a new tally starts with: the remembered ones when they carry over, else none. */
export const carriedFailures = (state: PlayState): number => (state.carryDeathFailures ? state.rememberedFailures : 0)

export const failuresText = (count: number): string => plural(count, 'death save failure', 'death save failures')

/**
 * The one place that keeps "marks exist only at 0 hit points" true, like `settleTimers` for timers: every writer of hit points ends with it,
 * and so does `reconcile`. Returns the same state when there is nothing to clear.
 */
export function settleDeathSaves(state: PlayState): PlayState {
  return state.vitals.hp > 0 && !isClearSaves(state.deathSaves) ? { ...state, deathSaves: emptyDeathSaves() } : state
}

/**
 * Marking a tally can end it. Becoming stable resets both tallies in the rules, so the failures go and the three successes stay as the sign of it
 * (the panel reads "Stable", and a hit afterwards starts the failures again). The memory of them is not touched.
 */
export function afterMark(saves: DeathSaves): DeathSaves {
  return deathStatus(0, saves) === 'stable' && saves.failures > 0 ? { ...saves, failures: 0 } : saves
}

export const isClearSaves = (saves: DeathSaves): boolean => saves.successes === 0 && saves.failures === 0

/**
 * The tally a tap on pip `pip` (1 to `DEATH_SAVE_LIMIT`) of one row asks for: a pip past the count marks up to it, a marked pip takes it back to the one before.
 * So tapping the last marked pip undoes it, which is the correction a mis-tap needs.
 */
export function countAfterPip(saves: DeathSaves, kind: DeathSaveKind, pip: number): number {
  return tallyOf(saves, kind) >= pip ? pip - 1 : pip
}

/**
 * What a blow did to the tally. `down`: it took the character from above 0 to 0 and a tally starts (with the failures carried over, if any). `dead`: instant death. `failure`: it
 * landed at 0 and marked one. `none`: nothing moved (soaked, survived, or already dead). `note` is what the table should be told, if anything.
 */
export interface DamageOutcome {
  kind: 'none' | 'down' | 'dead' | 'failure'
  saves: DeathSaves
  note: string | null
}

/**
 * What a blow does to the tally. `damageToHp` is the damage left once temporary hit points have soaked what they could. The checks run in
 * this order, each independent of the ones after it:
 *
 * - Nothing gets through, or the character survives it with hit points left: nothing changes.
 * - Already dead: nothing more to lose.
 * - Past 0 by at least the hit point maximum: dead outright, whatever the tally said ("Instant Death").
 * - Down to 0 from above it: a new tally, starting with the `carried` failures (`carriedFailures`).
 * - Any damage at 0: one failure (the rules make a critical hit two, which only the player knows: they mark the second by hand). A stable
 *   character who is hit stops being stable, so their successes go too (both tallies reset when a character becomes stable, so a hit starts the
 *   failures again from none, or from the carried ones).
 */
export function damageOutcome(hp: number, hpMax: number, damageToHp: number, saves: DeathSaves, carried: number): DamageOutcome {
  const unchanged: DamageOutcome = { kind: 'none', saves, note: null }
  if (damageToHp <= 0 || hp > damageToHp) return unchanged
  const before = deathStatus(hp, saves)
  if (before === 'dead') return unchanged
  if (damageToHp - hp >= hpMax) {
    return { kind: 'dead', saves: { successes: 0, failures: DEATH_SAVE_LIMIT }, note: 'Massive damage: dead outright' }
  }
  if (hp > 0) return { kind: 'down', saves: { successes: 0, failures: carried }, note: null }
  const wasStable = before === 'stable'
  const priorFailures = wasStable ? carried : saves.failures
  const next: DeathSaves = { successes: wasStable ? 0 : saves.successes, failures: priorFailures + 1 }
  const note = endingToast(before, deathStatus(0, next)) ?? `Damage at 0 hit points is a death save failure (${next.failures} of ${DEATH_SAVE_LIMIT}); a critical hit counts as two, so mark the second`
  return { kind: 'failure', saves: next, note }
}

/** The line shown when a mark brings the tally to its end, or null when nothing ended. */
export function endingToast(before: DeathStatus, after: DeathStatus): string | null {
  if (before === after) return null
  if (after === 'dead') return 'Three failures: the character dies'
  if (after === 'stable') return 'Three successes: stable at 0 hit points, no more death saves'
  return null
}
