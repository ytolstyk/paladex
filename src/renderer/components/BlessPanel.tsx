import { findKey } from '@/domain/findKeys'
import { useEffect, useState } from 'react'
import { BLESS_DICE, type BlessDie } from '@shared/constants'
import { rollDie } from '@/domain/dice'
import { selectBless } from '@/state/selectors'
import { usePlayStore } from '@/state/session'
import { DieFace } from './Die'

/**
 * Bless on this character: a die added to every attack roll and saving throw while it lasts, so it is rolled often and in place,
 * without the dice tray. Rolling spends and records nothing (the number is only shown), and it is marked by hand: the caster may
 * be someone else. A rest ends it.
 */
export function BlessPanel(): React.JSX.Element {
  const { held, die } = usePlayStore(selectBless)
  const setHeld = usePlayStore((s) => s.setBlessHeld)
  const setDie = usePlayStore((s) => s.setBlessDie)
  // `n` is new for every press, so the same number twice still pops.
  const [roll, setRoll] = useState<{ value: number; n: number } | null>(null)

  // The number stays until the next roll, like a die left on the table. It goes when Bless ends or the die changes.
  useEffect(() => {
    setRoll(null)
  }, [held, die])

  return (
    <section className="panel bless" data-find={findKey.panel('bless')} aria-label="Bless" data-held={held || undefined}>
      <span key={roll?.n ?? 0} className="bless__die" data-rolled={roll ? true : undefined}>
        <DieFace size={die} held={held} label={roll?.value} />
      </span>
      <div className="bless__id">
        <h2 className="bless__title">Bless</h2>
        <span className="bless__note muted">{held ? 'attacks & saves' : 'not on you'}</span>
      </div>
      <p className="sr-only" role="status">
        {roll ? `Bless d${die}: ${roll.value}${roll.n > 1 ? `, roll ${roll.n}` : ''}` : ''}
      </p>
      {held ? (
        <div className="bless__actions">
          <button type="button" className="btn bless__roll" onClick={() => setRoll((last) => ({ value: rollDie(die), n: (last?.n ?? 0) + 1 }))}>
            Roll d{die}
          </button>
          <button type="button" className="btn btn--action" onClick={() => setHeld(false)}>
            End
          </button>
        </div>
      ) : (
        <div className="bless__actions">
          <select className="field field--select" value={die} aria-label="Bless die size" onChange={(e) => setDie(Number(e.target.value) as BlessDie)}>
            {BLESS_DICE.map((size) => (
              <option key={size} value={size}>
                d{size}
              </option>
            ))}
          </select>
          <button type="button" className="btn" onClick={() => setHeld(true)}>
            Receive
          </button>
        </div>
      )}
    </section>
  )
}
