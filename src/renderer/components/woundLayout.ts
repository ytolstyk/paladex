import type { WoundId } from '@/domain/wounds'

/**
 * Where each wound mark goes and how big it is: screen layout, so it lives with the component and not in `domain/`. Keyed by mark id (the compiler
 * insists on one per mark). Marks sit in gutters and on panel edges so most of the sheet stays readable: the early ones are small and far apart, the
 * worst ones the largest. After moving or adding one, check a screenshot at about half the hit points lost and at 0 (see CLAUDE.md).
 */
export type Placement = {
  /** Width in rem; the height follows the shape (a drip is two and a half times as tall as it is wide). */
  size: number
  /** Degrees. */
  turn: number
  /** Mirrors the artwork, so one drawing serves for a mark on either side. */
  flip?: boolean
} & (
  | { anchor: 'window'; /** Centre, as a share of the window's width and height (0 to 100). */ x: number; y: number }
  | { anchor: 'top-edge'; /** Share of the window's width. */ x: number }
)

/** A drip's top edge tucks this far under the chrome it hangs from, so it seems to run off it. */
export const DRIP_TUCK_REM = -0.2

export const WOUND_PLACEMENT: Readonly<Record<WoundId, Placement>> = {
  w01: { anchor: 'window', x: 57, y: 24, size: 3, turn: 20 },
  w02: { anchor: 'top-edge', x: 79, size: 1.2, turn: 0 },
  w03: { anchor: 'window', x: 3, y: 52, size: 5.5, turn: -16 },
  w04: { anchor: 'window', x: 96, y: 86, size: 4.6, turn: 30 },
  w05: { anchor: 'window', x: 15, y: 91, size: 3.6, turn: 140 },
  w06: { anchor: 'window', x: 99.5, y: 46, size: 7, turn: 10 },
  w07: { anchor: 'top-edge', x: 90, size: 1.6, turn: 0, flip: true },
  w08: { anchor: 'window', x: 4, y: 7, size: 5, turn: 200 },
  w09: { anchor: 'window', x: 85, y: 40, size: 9, turn: 24 },
  w10: { anchor: 'window', x: 49, y: 94, size: 6.5, turn: 80, flip: true },
  w11: { anchor: 'window', x: 64, y: 70, size: 7, turn: 28, flip: true },
  w12: { anchor: 'top-edge', x: 21, size: 1.9, turn: 0 },
  w13: { anchor: 'window', x: 73, y: 26, size: 8, turn: 330 },
  w14: { anchor: 'window', x: 4, y: 74, size: 9, turn: -22, flip: true }
}
