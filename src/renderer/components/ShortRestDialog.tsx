import { useState } from 'react'
import { takeRest } from '@/domain/actions'
import { deathStatus } from '@/domain/deathSaves'
import { abilityMod, signed } from '@/domain/derived'
import { fillDice, parseDie } from '@/domain/diceEntry'
import { HIT_DIE_SIDES, healingOfDie, hitDiceLeft } from '@/domain/hitDice'
import { useScoredCharacter } from '@/hooks/useScoredCharacter'
import { catalog, usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'
import { Modal } from './Modal'

export function ShortRestDialog(): React.JSX.Element | null {
  return useUiStore((s) => s.shortRestOpen) ? <ShortRest /> : null
}

interface HitDieRowProps {
  number: number
  text: string
  con: number
  onChange(text: string): void
  onRemove(): void
}

function HitDieRow({ number, text, con, onChange, onRemove }: HitDieRowProps): React.JSX.Element {
  const face = parseDie(text, HIT_DIE_SIDES)
  const empty = text.trim() === ''
  const wrong = empty ? 'Enter the roll' : `1 to ${HIT_DIE_SIDES}`
  return (
    <li className="hit-dice__row">
      <input
        className="field dice-fields__die"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        maxLength={3}
        placeholder={`d${HIT_DIE_SIDES}`}
        aria-label={`Hit Die ${number} roll (1 to ${HIT_DIE_SIDES})`}
        aria-invalid={(!empty && face === null) || undefined}
        value={text}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="hit-dice__sum">{face === null ? wrong : `${face} ${con < 0 ? '−' : '+'} ${Math.abs(con)} = ${healingOfDie(face, con)}`}</span>
      <button type="button" className="btn" disabled={!empty} onClick={() => onChange(fillDice([text], 1, HIT_DIE_SIDES)[0]!)}>
        Roll
      </button>
      <button type="button" className="btn btn--quiet" aria-label={`Remove Hit Die ${number}`} onClick={onRemove}>
        ×
      </button>
    </li>
  )
}

/** Spend Hit Dice (rolled here or at the table) and finish the rest: one step, previewed by running the rest itself. */
function ShortRest(): React.JSX.Element | null {
  const play = usePlayStore((s) => s.play)
  const takeShortRest = usePlayStore((s) => s.takeRest)
  const close = useUiStore((s) => s.closeShortRest)
  const glowRest = useUiStore((s) => s.glowRest)
  const con = abilityMod(useScoredCharacter().abilities.con)
  const [texts, setTexts] = useState<string[]>([])

  if (!play) return null
  const left = hitDiceLeft(play.counters, catalog)
  const status = deathStatus(play.vitals.hp, play.deathSaves)
  const rolled = texts.map((text) => parseDie(text, HIT_DIE_SIDES)).filter((face): face is number => face !== null)
  const ready = rolled.length === texts.length
  const after = takeRest(play, catalog, 'short', 0, rolled).state.vitals

  const finish = (): void => {
    if (!ready || !takeShortRest('short', rolled)) return
    glowRest('short')
    close()
  }

  return (
    <Modal title="Short rest" onClose={close}>
      <p>
        {play.vitals.hp} of {play.vitals.hpMax} hit points. {left} Hit {left === 1 ? 'Die' : 'Dice'} left (d{HIT_DIE_SIDES}). Constitution {signed(con)} on each.
      </p>
      {status === 'dead' && <p className="sheet-dialog__warn">Hit Dice cannot help the dead.</p>}
      {status !== 'dead' && play.vitals.hp === 0 && (
        <p className="sheet-dialog__warn">The rules ask for at least 1 hit point to start a short rest. Your table&apos;s call.</p>
      )}
      <ul className="hit-dice">
        {texts.map((text, i) => (
          <HitDieRow
            key={i}
            number={i + 1}
            text={text}
            con={con}
            onChange={(next) => setTexts(texts.map((old, j) => (j === i ? next : old)))}
            onRemove={() => setTexts(texts.filter((_, j) => j !== i))}
          />
        ))}
      </ul>
      <button type="button" className="btn btn--action" disabled={status === 'dead' || texts.length >= left} onClick={() => setTexts([...texts, ''])}>
        Spend a Hit Die
      </button>
      <p className="sheet-dialog__total" aria-live="polite">
        Hit points {play.vitals.hp} → <strong>{after.hp}</strong> of {after.hpMax}
      </p>
      <p className="muted">The rest also gives back what a short rest restores. It can be undone as one step.</p>
      <button type="button" className="btn btn--action" disabled={!ready} onClick={finish}>
        Finish short rest
      </button>
    </Modal>
  )
}
