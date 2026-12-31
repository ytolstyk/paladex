import { useEffect, useState } from 'react'
import type { Payment, Spell } from '@shared/types'
import { availableCosts, samePayment } from '@/domain/cost'
import { paymentLevel, smitePayment, type DamageSetup } from '@/domain/damage'
import { roman } from '@/domain/derived'
import { paymentLabel } from '@/domain/labels'
import { RIDER_DICE } from '@/domain/riderDice'
import { turnActionOf, turnWarnings, warningText } from '@/domain/turn'
import { saveNameDraft } from '@/state/namePrompt'
import { catalog, usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'

/**
 * The smite on one attack: which one and at what level (the dice), and apart from that, paying for it. A smite cast from its card
 * still has dice to roll, so choosing dice never spends anything.
 */
export function useSmite(setup: DamageSetup, onCast: (spell: Spell) => void) {
  const prior = setup.prior
  const castSpell = usePlayStore((s) => s.cast)
  const [id, setId] = useState(prior?.spellId ?? '')
  const [level, setLevel] = useState(() => prior?.level ?? catalog.spellById(prior?.spellId ?? '')?.level ?? 1)
  const [picked, setPicked] = useState<Payment | null>(null)
  /** The casting made from here: its log time and the line to show. */
  const [cast, setCast] = useState<{ t: number; message: string } | null>(null)
  const [refused, setRefused] = useState(false)
  const spell = id ? catalog.spellById(id) : undefined
  // The casting these dice belong to: the one made here, else the earlier one when it is still the smite chosen.
  const rolledAt = cast?.t ?? (prior && prior.spellId === id ? prior.t : null)
  // Once the dialog (or this attack) is left, the smite counts as dealt with, or the next attack would add it again.
  useEffect(() => () => {
    if (rolledAt !== null) useUiStore.getState().markSmiteRolled(rolledAt)
  }, [rolledAt])

  const choose = (next: string): void => {
    setId(next)
    setLevel(catalog.spellById(next)?.level ?? 1)
    setPicked(null)
    setRefused(false)
  }

  const castNow = (payment: Payment): void => {
    if (!spell) return
    saveNameDraft()
    const ok = castSpell(spell.id, payment, { picked: picked !== null && samePayment(picked, payment) })
    setRefused(!ok)
    if (!ok) return
    const { play, toast } = usePlayStore.getState()
    setLevel(paymentLevel(payment, spell.level))
    setCast({ t: play?.log.at(-1)?.t ?? 0, message: toast?.msg ?? `Cast ${spell.name}` })
    onCast(spell)
  }

  return {
    spell,
    level,
    picked,
    cast,
    refused,
    isAlreadyCast: !cast && prior !== null && prior.spellId === id,
    choose,
    pickLevel: (next: number): void => {
      setLevel(next)
      setPicked(null)
    },
    // A payment picked by hand carries its level to the dice.
    pickPayment: (payment: Payment): void => {
      setPicked(payment)
      if (spell) setLevel(paymentLevel(payment, spell.level))
    },
    castNow
  }
}

type Smite = ReturnType<typeof useSmite>

export function SmiteSection({ smite, smites }: { smite: Smite; smites: readonly Spell[] }): React.JSX.Element {
  const { spell, level, cast } = smite
  return (
    <>
      <fieldset className="smite">
        <legend>Smite</legend>
        <select className="field" aria-label="Smite" value={spell?.id ?? ''} onChange={(e) => smite.choose(e.target.value)}>
          <option value="">No smite</option>
          {smites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {spell && (
          <select className="field" aria-label="Smite level for the dice" value={level} onChange={(e) => smite.pickLevel(Number(e.target.value))}>
            {catalog.slotCapacity.flatMap((capacity, i) => (capacity > 0 && i + 1 >= spell.level ? [<option key={i} value={i + 1}>{`Level ${roman(i + 1)} dice`}</option>] : []))}
          </select>
        )}
        {smite.isAlreadyCast && <p className="muted">Already cast this turn: no need to cast it again.</p>}
        {spell && RIDER_DICE[spell.id]?.note && <p className="muted">{RIDER_DICE[spell.id]!.note}</p>}
        {spell && !cast && <SmitePayment smite={smite} spell={spell} />}
      </fieldset>
      {cast && (
        <p className="sheet-dialog__done" role="status">
          ✓ {cast.message}. Undo is in the footer once you close this.
        </p>
      )}
    </>
  )
}

function SmitePayment({ smite, spell }: { smite: Smite; spell: Spell }): React.JSX.Element | null {
  const play = usePlayStore((s) => s.play)
  if (!play) return null
  const costs = availableCosts(play, spell, catalog)
  const payment = smitePayment(costs, smite.level, spell.level, smite.picked)
  const warnings = payment ? warningText(turnWarnings(play.turn, turnActionOf(spell, payment.kind === 'slot'))) : ''
  const ends = spell.concentration && play.concentration && play.concentration !== spell.id ? catalog.nameOf(play.concentration) : null
  const changesDice = payment !== null && paymentLevel(payment, spell.level) !== smite.level

  return (
    <div className="smite__pay">
      {costs.length > 1 && (
        <select
          className="field"
          aria-label="Pay with"
          value={payment ? paymentLabel(payment) : ''}
          onChange={(e) => {
            const next = costs.find((c) => paymentLabel(c) === e.target.value)
            if (next) smite.pickPayment(next)
          }}
        >
          {costs.map((c) => (
            <option key={paymentLabel(c)}>{paymentLabel(c)}</option>
          ))}
        </select>
      )}
      <button type="button" className="btn btn--action" disabled={!payment} onClick={() => payment && smite.castNow(payment)}>
        {payment ? `Cast it now (${paymentLabel(payment)})` : 'Nothing left to cast it with'}
      </button>
      {changesDice && <p className="sheet-dialog__warn">Nothing can pay at level {roman(smite.level)}: casting changes the dice.</p>}
      {warnings && <p className="sheet-dialog__warn">{warnings}</p>}
      {ends && <p className="sheet-dialog__warn">Casting ends your concentration on {ends}.</p>}
      {smite.refused && <p className="sheet-dialog__warn">That could not be cast.</p>}
    </div>
  )
}
