import { EXHAUSTION_MAX } from '../../shared/constants'
import { signed } from './derived'

/**
 * Exhaustion (2024 rules): each level takes 2 off every d20 roll (attacks, checks, saves, death saves, initiative) and 5 feet off
 * Speed, level 6 kills, and a long rest removes one level. The sheet's printed numbers stay base numbers: the penalty is said
 * beside them, and only a roll the app makes (initiative) or asks for (the concentration save) includes it, through `d20Modifier`.
 */
const D20_PENALTY_PER_LEVEL = 2
const SPEED_FEET_PER_LEVEL = 5

/** The rules in short, for the conditions panel. */
export const EXHAUSTION_RULES: readonly string[] = [
  `Each level: ${D20_PENALTY_PER_LEVEL} less on every d20 roll (attacks, checks and saves) and ${SPEED_FEET_PER_LEVEL} ft less Speed.`,
  `At level ${EXHAUSTION_MAX} you die.`,
  'A long rest removes one level.'
]

export const exhaustionPenalty = (level: number): number => D20_PENALTY_PER_LEVEL * level

/** The modifier a d20 roll the app makes or asks for really has: the character's own, less the exhaustion penalty. */
export const d20Modifier = (modifier: number, level: number): number => modifier - exhaustionPenalty(level)

/** "-4 to every d20 roll, Speed -10 ft", or what level 6 means. Empty at 0. */
export function exhaustionEffect(level: number): string {
  if (level <= 0) return ''
  if (level >= EXHAUSTION_MAX) return `Level ${EXHAUSTION_MAX}: you die`
  return `${signed(-exhaustionPenalty(level))} to every d20 roll, Speed -${SPEED_FEET_PER_LEVEL * level} ft`
}
