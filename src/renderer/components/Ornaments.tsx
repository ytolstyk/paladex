import type { DeathSaveKind } from '@shared/constants'

/**
 * Small heraldic graphics, drawn inline so they work offline under the strict CSP and take their colour from the
 * current theme (`currentColor`). All are decorative: hidden from assistive technology.
 */

interface IconProps {
  className?: string
}

const RUNE_TICK_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30)

const ICON_SVG = {
  viewBox: '0 0 24 24',
  width: 18,
  height: 18,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
  'aria-hidden': true,
  focusable: false
} as const

/** A cut gem: the spell slots. */
export function GemIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg {...ICON_SVG} className={className}>
      <path d="M12 2.5 20 8v8l-8 5.5L4 16V8z" />
      <path d="M4 8l8 3.2L20 8M12 11.2v10.3M8 5.2 12 11.2l4-6" strokeWidth={1.1} />
    </svg>
  )
}

/** An hourglass: this turn. */
export function HourglassIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg {...ICON_SVG} className={className}>
      <path d="M6 3h12M6 21h12M7 3c0 5 3.2 6.2 5 9-1.8 2.8-5 4-5 9M17 3c0 5-3.2 6.2-5 9 1.8 2.8 5 4 5 9" />
      <path d="M9.5 19h5l-2.5-3z" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** A heater shield: resources. */
export function ShieldIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg {...ICON_SVG} className={className}>
      <path d="M12 2.8 19.5 5v6.2c0 4.6-3.2 8-7.5 10-4.3-2-7.5-5.4-7.5-10V5z" />
      <path d="M12 6.5v11M7.6 10.5h8.8" strokeWidth={1.2} />
    </svg>
  )
}

/** A ring with a mark through it: conditions. */
export function ConditionIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg {...ICON_SVG} className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v5.5" strokeWidth={1.6} />
      <circle cx="12" cy="16.4" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** One side of the laurel wreath: a branch on an arc with a pair of leaves at each node. The other side is this one mirrored. */
const LAUREL_BRANCH = (
  <>
    <path d="M10.2 20.7A8.6 8.6 0 0 1 6.2 6.4" fill="none" strokeWidth={1.2} />
    <ellipse cx="7.7" cy="17.7" rx="2.4" ry="1.05" transform="rotate(-110 7.7 17.7)" />
    <ellipse cx="3.3" cy="16.8" rx="2.4" ry="1.05" transform="rotate(-150 3.3 16.8)" />
    <ellipse cx="5.9" cy="15.4" rx="2.4" ry="1.05" transform="rotate(-86 5.9 15.4)" />
    <ellipse cx="2.3" cy="12.7" rx="2.4" ry="1.05" transform="rotate(-126 2.3 12.7)" />
    <ellipse cx="5.3" cy="12.5" rx="2.4" ry="1.05" transform="rotate(-62 5.3 12.5)" />
    <ellipse cx="3" cy="8.6" rx="2.4" ry="1.05" transform="rotate(-102 3 8.6)" />
    <ellipse cx="5.9" cy="9.6" rx="2.4" ry="1.05" transform="rotate(-38 5.9 9.6)" />
    <ellipse cx="5.4" cy="5.1" rx="2.4" ry="1.05" transform="rotate(-78 5.4 5.1)" />
    <ellipse cx="7.6" cy="7.2" rx="2.4" ry="1.05" transform="rotate(-14 7.6 7.2)" />
  </>
)

/**
 * What is pressed into a marked death save seal: a laurel wreath round a gem for a success, a skull over crossed bones for a failure. Drawn, not typed,
 * so no font fallback can turn it into something else, and the two differ in shape as well as colour. Solid in `currentColor`; the eye sockets and the
 * gem take the seal's own deep tone (`.save-mark__hole`), so they read as cut into it.
 */
export function SaveMark({ kind }: { kind: DeathSaveKind }): React.JSX.Element {
  return (
    <svg className="save-mark" viewBox="0 0 24 24" width="66%" height="66%" fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'success' ? (
        <>
          {LAUREL_BRANCH}
          <g transform="matrix(-1 0 0 1 24.8 0)">{LAUREL_BRANCH}</g>
          <path className="save-mark__gem" d="M12.4 8.6l2 3.4-2 3.4-2-3.4z" stroke="none" />
        </>
      ) : (
        <>
          <path d="M5 14.8 19.8 21.2M19.8 14.8 5 21.2" fill="none" strokeWidth={1.9} />
          <circle cx="4.6" cy="14.5" r="1.4" stroke="none" />
          <circle cx="20.2" cy="14.5" r="1.4" stroke="none" />
          <circle cx="4.6" cy="21.5" r="1.4" stroke="none" />
          <circle cx="20.2" cy="21.5" r="1.4" stroke="none" />
          <path d="M12.4 2c-3.6 0-6.2 2.4-6.2 5.6 0 1.9.9 3.2 2.3 4v2.5h7.8v-2.5c1.4-.8 2.3-2.1 2.3-4C18.6 4.4 16 2 12.4 2z" stroke="none" />
          <g className="save-mark__hole" stroke="none">
            <circle cx="9.8" cy="7.8" r="1.6" />
            <circle cx="15" cy="7.8" r="1.6" />
            <path d="M12.4 10l-1 1.9h2z" />
          </g>
          <path className="save-mark__hole" d="M10.8 12.8v1.5M12.4 12.8v1.5M14 12.8v1.5" fill="none" strokeWidth={0.8} />
        </>
      )}
    </svg>
  )
}

export function SkullIcon({ className }: IconProps): React.JSX.Element {
  return (
    <svg {...ICON_SVG} className={className}>
      <path d="M12 3.5c-4.1 0-7 2.7-7 6.4 0 2.3 1.1 3.9 2.7 4.9V18h8.6v-3.2c1.6-1 2.7-2.6 2.7-4.9 0-3.7-2.9-6.4-7-6.4z" />
      <circle cx="9.3" cy="10.4" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="14.7" cy="10.4" r="1.3" fill="currentColor" stroke="none" />
      <path d="M10.2 18v2.5M13.8 18v2.5" strokeWidth={1.4} />
    </svg>
  )
}

/**
 * A ring of runes. It turns slowly (`.rune-ring` in app.css) while the paladin is concentrating: a quiet
 * "something is held" cue beside the text.
 */
export function RuneRing(): React.JSX.Element {
  return (
    <svg {...ICON_SVG} className="rune-ring" strokeWidth={1.2}>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6.6" strokeDasharray="1.6 2.2" />
      {RUNE_TICK_ANGLES.map((deg) => (
        <path key={deg} d="M12 2v2.2" transform={`rotate(${deg} 12 12)`} />
      ))}
      <path d="M12 8.2 13.1 10.9 15.8 12 13.1 13.1 12 15.8 10.9 13.1 8.2 12 10.9 10.9z" fill="currentColor" stroke="none" />
    </svg>
  )
}

/**
 * A four-pointed star in a ring: Heroic Inspiration. Drawn as outline only; `held` fills the star (`.heroic-icon[data-held]`, one rule for both windows), so "held" is a shape change as well as a colour one.
 */
export function HeroicIcon({ className, held = false }: IconProps & { held?: boolean }): React.JSX.Element {
  return (
    <svg {...ICON_SVG} width={30} height={30} className={className ? `heroic-icon ${className}` : 'heroic-icon'} data-held={held || undefined}>
      <circle cx="12" cy="12" r="10.4" strokeWidth={1.1} />
      <path d="M12 3.6 14 10l6.4 2-6.4 2-2 6.4-2-6.4L3.6 12 10 10z" data-lit="" />
      <path d="M5.4 5.4 7 7M18.6 5.4 17 7M5.4 18.6 7 17M18.6 18.6 17 17" strokeWidth={1.2} />
    </svg>
  )
}

/** A rule with a lozenge in the middle, to close a heading or part a page. */
export function Flourish({ className }: IconProps): React.JSX.Element {
  return (
    <div className={className ? `flourish ${className}` : 'flourish'} aria-hidden="true">
      <i />
    </div>
  )
}
