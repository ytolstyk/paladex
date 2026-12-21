import type { CounterDef } from '@shared/types'
import { selectCounters } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { ShieldIcon } from './Ornaments'

/** Pools bigger than this get ±5 buttons as well as ±1 (Lay On Hands is spent in chunks). */
const BIG_POOL = 10

/**
 * The count of a pool as a field: type the number left and press Enter or leave the field. It is held to 0 and the maximum, and goes in as the
 * difference from what was left (an ordinary spend or restore), so it is one undo step and a log line like the buttons. Escape or junk puts it back.
 * Uncontrolled and keyed by `left`, so a change from anywhere else (a button, Undo, a rest) shows at once.
 */
function PoolCount({ def, left }: { def: CounterDef; left: number }): React.JSX.Element {
  const adjustCounter = usePlayStore((s) => s.adjustCounter)
  const commit = (field: HTMLInputElement): void => {
    const typed = Number.parseInt(field.value, 10)
    // `adjustCounter` holds the result to 0 and the maximum (a typed 99 restores what is missing).
    if (Number.isSafeInteger(typed) && typed !== left) adjustCounter(def.id, typed - left)
    field.value = String(left) // the change, if any, remounts the field; this covers "nothing changed"
  }
  return (
    <span className="resource__count">
      <input
        key={left}
        className="count-field"
        type="number"
        min={0}
        max={def.max}
        inputMode="numeric"
        defaultValue={left}
        aria-label={`${def.label} left (of ${def.max})`}
        onFocus={(e) => e.currentTarget.select()}
        onWheel={(e) => e.currentTarget.blur()} // a scroll over the field must not step the number
        onBlur={(e) => commit(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'Escape') {
            e.stopPropagation() // cancel the typing only, not a popover or the settings page behind it
            e.currentTarget.value = String(left)
            e.currentTarget.blur()
          }
        }}
      />
      /{def.max}
    </span>
  )
}

function Pool({ def, left }: { def: CounterDef; left: number }): React.JSX.Element {
  const adjustCounter = usePlayStore((s) => s.adjustCounter)
  const steps = def.max > BIG_POOL ? [5, 1] : [1]
  return (
    <span className="pool">
      {steps.map((n) => (
        <button key={`-${n}`} type="button" className="step" aria-label={`Spend ${n} ${def.label}`} onClick={() => adjustCounter(def.id, -n)}>
          −{n}
        </button>
      ))}
      <PoolCount def={def} left={left} />
      {[...steps].reverse().map((n) => (
        <button key={`+${n}`} type="button" className="step" aria-label={`Restore ${n} ${def.label}`} onClick={() => adjustCounter(def.id, n)}>
          +{n}
        </button>
      ))}
    </span>
  )
}

function Pips({ def, left }: { def: CounterDef; left: number }): React.JSX.Element {
  const adjustCounter = usePlayStore((s) => s.adjustCounter)
  return (
    <span className="pips" role="group" aria-label={`${def.label}: ${left} of ${def.max} left`}>
      {Array.from({ length: def.max }, (_, i) => {
        const full = i < left
        return (
          <button
            key={i}
            type="button"
            className="pip"
            data-state={full ? 'full' : 'spent'}
            aria-label={`${def.label} ${i + 1}: ${full ? 'available, tap to spend' : 'spent, tap to restore'}`}
            onClick={() => adjustCounter(def.id, full ? -1 : 1)}
          />
        )
      })}
    </span>
  )
}

export function ResourcePanel(): React.JSX.Element {
  const used = usePlayStore(selectCounters)
  return (
    <section className="panel" aria-label="Resources">
      <h2 className="panel__title">
        <ShieldIcon />
        Resources
      </h2>
      <ul className="resources">
        {catalog.counters.map((c) => {
          const left = Math.max(0, c.max - (used[c.id] ?? 0))
          return (
            <li key={c.id} className="resource" title={c.note}>
              <span className="resource__label">{c.label}</span>
              {c.kind === 'uses' ? <Pips def={c} left={left} /> : <Pool def={c} left={left} />}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
