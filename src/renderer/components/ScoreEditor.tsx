import { useState } from 'react'
import { ABILITY_NAMES, MAX_SCORE_EFFECTS, SCORE_EFFECT_KINDS, SCORE_LABEL_MAX, SCORE_MAX, SCORE_UNTIL_MAX, SCORE_VALUE_MIN, type ScoreEffect, type ScoreEffectKind } from '@shared/constants'
import type { AbilityId } from '@shared/types'
import { isScoreValue } from '@/domain/scoreActions'
import { arranged, breakdownOf, draftKeys, itemKey, moveInDraft, stackKeys, type OrderDraft, type ScorePart } from '@/domain/scores'
import { settleVitals } from '@/domain/scoreState'
import { DEFAULT_ENDING, effectText, SCORE_ENDINGS, SCORE_KIND_LABEL, type ScoreEndingId } from '@/domain/scoreText'
import { selectScoreChanges } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { Chip } from './Chip'
import { CountField } from './CountField'

/** The form for one new effect. Keyed by ability, so switching abilities starts it over. */
function AddEffect({ ability }: { ability: AbilityId }): React.JSX.Element {
  const add = usePlayStore((s) => s.addScoreEffect)
  const full = usePlayStore((s) => selectScoreChanges(s).effects.length >= MAX_SCORE_EFFECTS)
  const [kind, setKind] = useState<ScoreEffectKind>('reduce')
  const [value, setValue] = useState('')
  const [label, setLabel] = useState('')
  // Null until the player picks one: the usual ending then follows the kind.
  const [picked, setPicked] = useState<ScoreEndingId | null>(null)
  const [other, setOther] = useState('')
  const [isCancelledByItem, setCancelledByItem] = useState(false)
  // The worn item that could cancel the new effect: the first one that is on.
  const item = usePlayStore((s) => catalog.character.abilitySets.find((i) => i.ability === ability && !selectScoreChanges(s).itemsOff.includes(itemKey(i))))

  const endingId = picked ?? DEFAULT_ENDING[kind]
  const ending = SCORE_ENDINGS.find((e) => e.id === endingId)!
  const amount = Number(value)
  const valid = isScoreValue(amount) && !full

  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!valid) return
    const until = endingId === 'other' ? other : ending.until
    if (add({ ability, kind, value: amount, label, until, endsOn: ending.endsOn }, item !== undefined && isCancelledByItem)) {
      setValue('')
      setLabel('')
      setCancelledByItem(false)
    }
  }

  return (
    <form className="score-editor__form" onSubmit={submit}>
      <label className="score-editor__field">
        <span>Effect</span>
        <select className="field field--select" value={kind} onChange={(e) => setKind(e.target.value as ScoreEffectKind)}>
          {SCORE_EFFECT_KINDS.map((k) => (
            <option key={k} value={k}>
              {SCORE_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="score-editor__field">
        <span>{kind === 'floor' || kind === 'exact' ? 'Score' : 'Points'}</span>
        <input className="field field--amount" type="number" min={SCORE_VALUE_MIN} max={SCORE_MAX} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <label className="score-editor__field score-editor__field--wide">
        <span>Cause</span>
        <input className="field" type="text" maxLength={SCORE_LABEL_MAX} placeholder="Mummy's curse" value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      <label className="score-editor__field">
        <span>Ends with</span>
        <select className="field field--select" value={endingId} onChange={(e) => setPicked(e.target.value as ScoreEndingId)}>
          {SCORE_ENDINGS.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </select>
      </label>
      {item && (
        <label className="score-editor__field">
          <span>{item.source}</span>
          <select className="field field--select" value={isCancelledByItem ? 'under' : 'over'} onChange={(e) => setCancelledByItem(e.target.value === 'under')}>
            <option value="over">This changes its number</option>
            <option value="under">It cancels this</option>
          </select>
        </label>
      )}
      {endingId === 'other' && (
        <label className="score-editor__field score-editor__field--wide">
          <span>Until</span>
          <input className="field" type="text" maxLength={SCORE_UNTIL_MAX} placeholder="the idol is destroyed" value={other} onChange={(e) => setOther(e.target.value)} />
        </label>
      )}
      <button type="submit" className="btn" disabled={!valid} title={full ? `No more than ${MAX_SCORE_EFFECTS} effects at once: end one first` : undefined}>
        Add effect
      </button>
    </form>
  )
}

interface StackRowProps {
  part: ScorePart
  /** The effect this row is, when it is not a sheet item. */
  effect: ScoreEffect | undefined
  isFirst: boolean
  isLast: boolean
  onMove(by: -1 | 1): void
}

/** One step of the score's stack: what it is, the score after it, the buttons that move it, and the one that ends or switches it. */
function StackRow({ part, effect, isFirst, isLast, onMove }: StackRowProps): React.JSX.Element {
  const setItem = usePlayStore((s) => s.setScoreItem)
  const end = usePlayStore((s) => s.endScoreEffect)
  const title = effect ? effectText(effect) : `${part.source}: override ${part.value}`
  const detail = [part.idle === 'off' ? 'off' : part.idle ? 'no effect' : '', effect?.until ? `Until ${effect.until}` : ''].filter(Boolean).join(' · ')
  // `aria-disabled`, not `disabled`: a row moved to an end keeps keyboard focus on the button that moved it.
  const move = (by: -1 | 1, blocked: boolean): React.JSX.Element => (
    <button type="button" className="btn btn--quiet" aria-disabled={blocked} aria-label={`Move ${title} ${by < 0 ? 'earlier' : 'later'}`} onClick={() => !blocked && onMove(by)}>
      {by < 0 ? '▲' : '▼'}
    </button>
  )

  return (
    <li className="effect score-stack__row" data-kind={part.kind}>
      <span className="effect__text">
        <strong>{title}</strong>
        {detail && <span className="muted">{detail}</span>}
      </span>
      <span className="score-stack__total">→ {part.total}</span>
      {(!isFirst || !isLast) && (
        <span className="score-stack__move">
          {move(-1, isFirst)}
          {move(1, isLast)}
        </span>
      )}
      {effect ? (
        <button type="button" className="btn btn--action" aria-label={`End ${title}`} onClick={() => end(effect.id)}>
          End
        </button>
      ) : (
        <Chip pressed={part.idle !== 'off'} onClick={() => setItem(part.key, part.idle === 'off')}>
          {part.idle === 'off' ? 'Switched off' : 'Attuned'}
        </Chip>
      )}
    </li>
  )
}

/**
 * Everything that makes one ability score, with the means to change it: the base, then items on the sheet and temporary effects in
 * the order they apply. Moving a row only drafts an order; nothing changes until it is applied, so hit points are never capped by an
 * arrangement passed through on the way. Mounted per ability.
 */
export function ScoreEditor({ ability, onClose }: { ability: AbilityId; onClose(): void }): React.JSX.Element {
  const changes = usePlayStore(selectScoreChanges)
  const play = usePlayStore((s) => s.play)
  const setBase = usePlayStore((s) => s.setScoreBase)
  const setOrder = usePlayStore((s) => s.setScoreOrder)
  const [draft, setDraft] = useState<OrderDraft | null>(null)

  const committed = stackKeys(catalog.character, changes, ability)
  const drafted = draftKeys(draft, committed)
  const shown = drafted ? arranged(changes, ability, drafted) : changes
  const { base, sheetBase, effects, parts, score } = breakdownOf(catalog.character, shown, ability)
  const current = breakdownOf(catalog.character, changes, ability)
  const keys = parts.map((p) => p.key)
  const isDirty = drafted !== null
  const name = ABILITY_NAMES[ability]
  const hpMax = play && isDirty ? settleVitals({ ...play, scoreChanges: shown }, catalog.character).vitals.hpMax : null

  const move = (index: number, by: -1 | 1): void => setDraft(moveInDraft(committed, keys, index, by))
  const apply = (): void => {
    setOrder(ability, keys)
    setDraft(null)
  }

  return (
    <section className="panel score-editor" aria-label={`Adjust ${name}`}>
      <header className="score-editor__head">
        <h3 className="panel__title">
          {name}: {current.score}
        </h3>
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Done
        </button>
      </header>

      <p className="score-editor__row">
        <span>Base score</span>
        <CountField value={base} min={SCORE_VALUE_MIN} max={SCORE_MAX} label={`Base ${name}`} onCommit={(typed) => setBase(ability, typed)} />
        {base !== sheetBase && (
          <button type="button" className="btn btn--action" onClick={() => setBase(ability, null)}>
            Back to the sheet&apos;s {sheetBase}
          </button>
        )}
      </p>

      {parts.length > 0 && (
        <>
          <p className="muted score-editor__note">
            Applied from top to bottom.
            {current.items.length > 0 && ' Effects below your item change its number; a reduction above it is cancelled by it.'}
          </p>
          <ol className="effect-list">
            {parts.map((part, i) => (
              <StackRow key={part.key} part={part} effect={effects.find((e) => e.id === part.key)} isFirst={i === 0} isLast={i === parts.length - 1} onMove={(by) => move(i, by)} />
            ))}
          </ol>
        </>
      )}

      {isDirty && (
        <p className="score-editor__row" role="status">
          <button type="button" className="btn" onClick={apply}>
            Apply order: {name} {current.score} → {score}
          </button>
          <button type="button" className="btn btn--quiet" onClick={() => setDraft(null)}>
            Cancel
          </button>
          {hpMax !== null && play && hpMax !== play.vitals.hpMax && (
            <span className="muted">
              Maximum hit points {play.vitals.hpMax} → {hpMax}
            </span>
          )}
        </p>
      )}

      <AddEffect key={ability} ability={ability} />
      <p className="muted score-editor__note">Added by mistake? Use Undo. Ending an effect does not heal hit points it took.</p>
    </section>
  )
}
