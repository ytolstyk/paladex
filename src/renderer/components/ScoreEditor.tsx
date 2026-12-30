import { useState } from 'react'
import { ABILITY_NAMES, MAX_SCORE_EFFECTS, SCORE_EFFECT_KINDS, SCORE_LABEL_MAX, SCORE_MAX, SCORE_UNTIL_MAX, SCORE_VALUE_MIN, type ScoreEffectKind } from '@shared/constants'
import type { AbilityId } from '@shared/types'
import { isScoreValue } from '@/domain/scoreActions'
import { breakdownOf } from '@/domain/scores'
import { DEFAULT_ENDING, effectText, SCORE_ENDINGS, SCORE_KIND_LABEL, type ScoreEndingId } from '@/domain/scoreText'
import { selectScoreChanges } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { Chip } from './Chip'
import { CountField } from './CountField'
import { EffectRow } from './EffectRow'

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

  const endingId = picked ?? DEFAULT_ENDING[kind]
  const ending = SCORE_ENDINGS.find((e) => e.id === endingId)!
  const amount = Number(value)
  const valid = isScoreValue(amount) && !full

  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!valid) return
    const until = endingId === 'other' ? other : ending.until
    if (add({ ability, kind, value: amount, label, until, endsOn: ending.endsOn })) {
      setValue('')
      setLabel('')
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

/** Everything that makes one ability score, with the means to change it: the base, items on the sheet, and temporary effects. */
export function ScoreEditor({ ability, onClose }: { ability: AbilityId; onClose(): void }): React.JSX.Element {
  const changes = usePlayStore(selectScoreChanges)
  const setBase = usePlayStore((s) => s.setScoreBase)
  const setItem = usePlayStore((s) => s.setScoreItem)
  const end = usePlayStore((s) => s.endScoreEffect)
  const { base, sheetBase, items, effects, score } = breakdownOf(catalog.character, changes, ability)
  const name = ABILITY_NAMES[ability]

  return (
    <section className="panel score-editor" aria-label={`Adjust ${name}`}>
      <header className="score-editor__head">
        <h3 className="panel__title">
          {name}: {score}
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

      {items.map((item) => (
        <p key={item.key} className="score-editor__row">
          <span>
            {item.source}: override {item.value}
          </span>
          <Chip pressed={item.on} onClick={() => setItem(item.key, !item.on)}>
            {item.on ? 'Attuned' : 'Switched off'}
          </Chip>
        </p>
      ))}

      {effects.length > 0 && (
        <ul className="effect-list">
          {effects.map((effect) => (
            <EffectRow key={effect.id} title={effectText(effect)} detail={effect.until ? `Until ${effect.until}` : ''} kind={effect.kind} onEnd={() => end(effect.id)} />
          ))}
        </ul>
      )}

      <AddEffect key={ability} ability={ability} />
      <p className="muted score-editor__note">Added by mistake? Use Undo. Ending an effect does not heal hit points it took.</p>
    </section>
  )
}
