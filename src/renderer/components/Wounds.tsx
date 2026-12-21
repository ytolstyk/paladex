import { memo, useRef } from 'react'
import { WOUND_MARKS, type WoundShape } from '@/domain/wounds'
import { selectWoundCount } from '@/state/selectors'
import { usePlayStore } from '@/state/session'
import { DRIP_TUCK_REM, WOUND_PLACEMENT, type Placement } from './woundLayout'

/**
 * Blood and scratches on the window, more of them the more hit points are gone (`domain/wounds.ts` decides which, `styles/wounds.css` paints
 * them from palette tokens). A static, `aria-hidden` layer above the content that never takes a click. Each mark is its own element keyed by id,
 * so a new wound splashes in once and the ones already there are left alone. `SheetWounds` reads the store itself, so crossing a wound band
 * re-renders this layer and nothing above it.
 */

/** The drawings, in a 100 wide box (the drip is 40 wide). Fills are `currentColor` (the blood); `data-edge` paths are the pale lip of a cut. */
const ART: Record<WoundShape, { viewBox: string; body: React.JSX.Element }> = {
  splat: {
    viewBox: '0 0 100 100',
    body: (
      <>
        <path d="M50 27c8-2 13 3 16 9 6 0 13 3 12 11-1 6-6 8-8 12 3 7-1 14-9 14-5 0-8-3-10-5-6 4-15 3-17-4-1-4 0-7 2-9-6-3-9-9-6-15 2-4 6-5 9-5 1-4 5-7 11-8z" />
        <path d="M50 28 46 6l8 21zM67 40l23-8-19 15zM33 66 12 76l22-3zM66 70l14 20-20-12zM36 36 14 22l25 8z" />
        <circle cx="20" cy="40" r="4" />
        <circle cx="84" cy="26" r="3" />
        <circle cx="78" cy="78" r="5" />
        <circle cx="26" cy="82" r="3" />
        <circle cx="10" cy="58" r="2.2" />
        <circle cx="92" cy="56" r="2.6" />
        <circle cx="40" cy="12" r="2" />
        <circle cx="62" cy="12" r="1.6" />
        <ellipse cx="46" cy="42" rx="5" ry="3" data-wet="" transform="rotate(-30 46 42)" />
      </>
    )
  },
  speckle: {
    viewBox: '0 0 100 100',
    body: (
      <>
        <circle cx="30" cy="34" r="6" />
        <circle cx="52" cy="22" r="3.2" />
        <circle cx="68" cy="44" r="5" />
        <circle cx="46" cy="58" r="2.6" />
        <circle cx="22" cy="62" r="3" />
        <circle cx="76" cy="70" r="2.2" />
        <circle cx="58" cy="78" r="4" />
        <circle cx="36" cy="82" r="1.8" />
        <circle cx="84" cy="24" r="1.6" />
        <ellipse cx="29" cy="32" rx="2.2" ry="1.4" data-wet="" transform="rotate(-30 29 32)" />
      </>
    )
  },
  drip: {
    viewBox: '0 0 40 100',
    body: (
      <>
        <path d="M16 0h8c1 14 1 26 0 38-1 10 1 18 2.4 27 1.4 7.5-1 14.5-6.4 14.5s-7.8-7-6.4-14.5C15.4 56 17 48 16 38 15 26 15 14 16 0z" />
        <path d="M30 0h4c.6 9 .4 17 0 24l.4 7c.2 3-.8 5.4-2.4 5.4S29.6 34 29.6 31L30 24C29.7 17 29.5 9 30 0z" />
        <ellipse cx="21" cy="72" rx="1.4" ry="3.2" data-wet="" />
      </>
    )
  },
  claw: {
    viewBox: '0 0 100 100',
    body: (
      <>
        <path d="M14 4Q38 48 40 94Q24 50 14 4z" />
        <path d="M36 2Q60 46 63 96Q46 50 36 2z" />
        <path d="M58 7Q80 46 84 90Q68 48 58 7z" />
        <path data-edge="" d="M13 3Q36 48 38 92M35 1Q58 46 61 94M57 6Q78 46 82 88" />
        <circle cx="41" cy="82" r="2.4" />
        <circle cx="64" cy="86" r="2" />
        <circle cx="86" cy="80" r="2.6" />
      </>
    )
  },
  slash: {
    viewBox: '0 0 100 100',
    body: (
      <>
        <path d="M5 74Q54 38 96 10Q58 54 5 74z" />
        <path data-edge="" d="M4 72Q53 36 95 8" />
        <circle cx="30" cy="58" r="2.4" />
        <circle cx="58" cy="40" r="1.7" />
        <circle cx="78" cy="30" r="2.8" />
        <circle cx="44" cy="50" r="1.2" />
      </>
    )
  }
}

/** Custom properties are how a mark's own numbers reach the stylesheet (no per-mark CSS rule). */
type MarkStyle = React.CSSProperties & Record<'--turn' | '--flip', string>

/** `top-edge` marks hang from `--wound-anchor-top`, which each window sets to its own chrome's lower edge (`wounds.css`). */
function markStyle(place: Placement): MarkStyle {
  const common = { width: `${place.size}rem`, '--turn': `${place.turn}deg`, '--flip': place.flip ? '-1' : '1' }
  return place.anchor === 'window'
    ? { ...common, left: `${place.x}%`, top: `${place.y}%` }
    : { ...common, left: `${place.x}%`, top: `calc(var(--wound-anchor-top) + ${DRIP_TUCK_REM}rem)` }
}

/** `count` is how many of the marks (in order) are on show. Memoised on that one number, so a push that moves nothing else costs nothing. */
export const Wounds = memo(function Wounds({ count }: { count: number }): React.JSX.Element | null {
  // Marks already there when the window opened do not splash in: only a wound that lands while it is open does. Healing wipes marks off,
  // so the settled number never exceeds what is showing (one that comes back after a heal is a new wound and lands).
  const settledRef = useRef(count)
  settledRef.current = Math.min(settledRef.current, count)
  const settled = settledRef.current
  if (count <= 0) return null
  return (
    <div className="wounds" aria-hidden="true">
      {WOUND_MARKS.slice(0, count).map((mark, index) => {
        const art = ART[mark.shape]
        return (
          <svg
            key={mark.id}
            className="wound"
            data-shape={mark.shape}
            data-settled={index < settled || undefined}
            style={markStyle(WOUND_PLACEMENT[mark.id])}
            viewBox={art.viewBox}
            focusable={false}
          >
            {art.body}
          </svg>
        )
      })}
    </div>
  )
})

/** The sheet's layer: the hit points come from the play store. (The companion draws `Wounds` from its own view.) */
export function SheetWounds(): React.JSX.Element {
  return <Wounds count={usePlayStore(selectWoundCount)} />
}
