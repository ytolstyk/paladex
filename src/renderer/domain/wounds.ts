import { hpPercent } from './vitals'

/**
 * Blood and scratches that gather on the window as the character is hurt. Pure and React-free: this decides WHICH marks show (by hit points lost);
 * where each one goes is `components/woundLayout.ts`, how it is drawn is `components/Wounds.tsx`, and how it looks is `styles/wounds.css`.
 * Nothing here is saved: the marks are a function of hit points, so healing wipes them off, and a rest (which heals) does too.
 */

export type WoundShape = 'splat' | 'speckle' | 'drip' | 'claw' | 'slash'

export interface WoundMark {
  /** Stable and never renumbered, so a mark already on the window is not redrawn (and does not splash in again) when another one joins it. */
  id: string
  shape: WoundShape
  /** The share of hit points lost (0 to 1) at which it appears. */
  at: number
}

/** Ascending by `at`: the first `woundCount` of them are the ones on show. The last waits for 0 hit points. */
export const WOUND_MARKS = [
  { id: 'w01', shape: 'speckle', at: 0.08 },
  { id: 'w02', shape: 'drip', at: 0.16 },
  { id: 'w03', shape: 'slash', at: 0.24 },
  { id: 'w04', shape: 'splat', at: 0.32 },
  { id: 'w05', shape: 'speckle', at: 0.4 },
  { id: 'w06', shape: 'claw', at: 0.48 },
  { id: 'w07', shape: 'drip', at: 0.56 },
  { id: 'w08', shape: 'splat', at: 0.64 },
  { id: 'w09', shape: 'claw', at: 0.72 },
  { id: 'w10', shape: 'splat', at: 0.8 },
  { id: 'w11', shape: 'slash', at: 0.86 },
  { id: 'w12', shape: 'drip', at: 0.91 },
  { id: 'w13', shape: 'splat', at: 0.96 },
  { id: 'w14', shape: 'claw', at: 1 }
] as const satisfies readonly WoundMark[]

export type WoundId = (typeof WOUND_MARKS)[number]['id']

/** Float noise (1 - 7/10 is 0.30000000000000004) must not make a loss that lands exactly on a threshold miss it. */
const THRESHOLD_TOLERANCE = 1e-9

/** The share of the maximum that has been lost, 0 to 1. Temporary hit points are a buffer, not health, so they never hide a wound. */
export function hpLostShare(hp: number, hpMax: number): number {
  return hpMax <= 0 ? 0 : 1 - hpPercent(hp, hpMax) / 100
}

/** How many of `WOUND_MARKS` are on show: the number whose threshold the loss has reached. At 0 hit points that is all of them. */
export function woundCount(hp: number, hpMax: number): number {
  const lost = hpLostShare(hp, hpMax)
  const reached = WOUND_MARKS.findIndex((mark) => mark.at > lost + THRESHOLD_TOLERANCE)
  return reached === -1 ? WOUND_MARKS.length : reached
}
