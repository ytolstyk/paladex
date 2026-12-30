import { useState } from 'react'
import { BUFF_STATS, isBuffMod, MAX_BUFF_MODS, SCORE_LABEL_MAX, SCORE_UNTIL_MAX, type Buff, type BuffStat } from '@shared/constants'
import { buffProblem } from '@/domain/buffActions'
import { BUFF_PRESETS, BUFF_STAT_LABEL, presetById, type BuffPreset } from '@/domain/buffs'
import { SCORE_ENDINGS, type ScoreEndingId } from '@/domain/scoreText'
import { catalog, usePlayStore } from '@/state/session'

interface Row {
  stat: BuffStat
  value: string
}

const rowsOf = (preset: BuffPreset | undefined): Row[] => (preset ? preset.mods.map((m) => ({ stat: m.stat, value: String(m.value) })) : [{ stat: 'ac', value: '' }])

/** A magic weapon cannot take Magic Weapon. */
const weaponsFor = (preset: BuffPreset | undefined) => catalog.character.weapons.filter((w) => !preset?.needsWeapon || !w.magic)

/** A row with no amount adds nothing (a note-only effect); one with a bad amount stops the form. */
function modsOf(rows: readonly Row[]): Buff['mods'] | null {
  const filled = rows.filter((r) => r.value.trim() !== '')
  const mods = filled.map((r) => ({ stat: r.stat, value: Number(r.value) }))
  return mods.every(isBuffMod) ? mods : null
}

interface BuffFormProps {
  /** A preset the player said is on them (their own casting), or null for an empty form. */
  offered: BuffPreset | null
  onDone(): void
}

/** The form for one effect: a known spell, or anything the player names. Keyed by `offered`, so it starts over when that changes. */
export function BuffForm({ offered, onDone }: BuffFormProps): React.JSX.Element {
  const add = usePlayStore((s) => s.addBuff)
  const play = usePlayStore((s) => s.play)
  const [presetId, setPresetId] = useState<Buff['preset']>(offered?.id ?? null)
  const preset = presetById(presetId)
  const [label, setLabel] = useState(offered?.name ?? '')
  const [rows, setRows] = useState<Row[]>(() => rowsOf(offered ?? undefined))
  const [weaponId, setWeaponId] = useState('')
  // Null until the player picks one: a spell someone else cast ends with its usual rest, anything else when they say so.
  const [picked, setPicked] = useState<ScoreEndingId | null>(null)
  const [other, setOther] = useState('')

  const endingId: ScoreEndingId = picked ?? (preset ? (preset.endsOn === 'long' ? 'long-rest' : 'short-rest') : 'manual')
  const ending = SCORE_ENDINGS.find((e) => e.id === endingId)!
  const mods = modsOf(rows)
  const forWeapon = rows.some((r) => r.stat === 'attack' || r.stat === 'damage')
  const draft: Omit<Buff, 'id'> = {
    label: label.trim(),
    // The player's own casting follows that spell's timer, so no rest or note is needed.
    until: offered ? '' : endingId === 'other' ? other : ending.until,
    endsOn: offered ? null : ending.endsOn,
    preset: presetId,
    spellId: offered?.spellId ?? null,
    weaponId: forWeapon && weaponId !== '' ? weaponId : null,
    mods: mods ?? []
  }
  const problem = mods === null ? 'An amount is out of range.' : play ? buffProblem(play, catalog, { ...draft, id: '' }) : null

  const choose = (id: string): void => {
    const next = BUFF_PRESETS.find((p) => p.id === id)
    setPresetId(next?.id ?? null)
    setLabel(next?.name ?? '')
    setRows(rowsOf(next))
    setWeaponId('')
    setPicked(null)
  }

  const setRow = (index: number, change: Partial<Row>): void => setRows(rows.map((r, i) => (i === index ? { ...r, ...change } : r)))

  const submit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!problem && add(draft)) onDone()
  }

  return (
    <form className="buff-form" onSubmit={submit}>
      {!offered && (
        <label className="buff-form__field">
          <span>Spell or custom</span>
          <select className="field field--select" value={presetId ?? ''} onChange={(e) => choose(e.target.value)}>
            <option value="">Custom</option>
            {BUFF_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="buff-form__field">
        <span>Name</span>
        <input className="field" type="text" maxLength={SCORE_LABEL_MAX} placeholder="Mummy's curse" value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      {rows.map((row, index) => (
        <div key={index} className="buff-form__mod">
          <select className="field field--select" aria-label={`What change ${index + 1} affects`} value={row.stat} onChange={(e) => setRow(index, { stat: e.target.value as BuffStat })}>
            {BUFF_STATS.map((stat) => (
              <option key={stat} value={stat}>
                {BUFF_STAT_LABEL[stat]}
              </option>
            ))}
          </select>
          <input
            className="field field--amount"
            type="number"
            inputMode="numeric"
            aria-label={`Amount of change ${index + 1} (negative for a penalty)`}
            placeholder="±"
            value={row.value}
            onChange={(e) => setRow(index, { value: e.target.value })}
          />
        </div>
      ))}
      {rows.length < MAX_BUFF_MODS && (
        <button type="button" className="link-button" onClick={() => setRows([...rows, { stat: 'saves', value: '' }])}>
          Add another change
        </button>
      )}
      {forWeapon && (
        <label className="buff-form__field">
          <span>Weapon</span>
          <select className="field field--select" value={weaponId} onChange={(e) => setWeaponId(e.target.value)}>
            <option value="">{preset?.needsWeapon ? 'Choose…' : 'Every weapon'}</option>
            {weaponsFor(preset).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {!offered && (
        <label className="buff-form__field">
          <span>Ends with</span>
          <select className="field field--select" value={endingId} onChange={(e) => setPicked(e.target.value as ScoreEndingId)}>
            {SCORE_ENDINGS.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {!offered && endingId === 'other' && (
        <label className="buff-form__field">
          <span>Until</span>
          <input className="field" type="text" maxLength={SCORE_UNTIL_MAX} placeholder="the curse is lifted" value={other} onChange={(e) => setOther(e.target.value)} />
        </label>
      )}
      <p className="muted buff-form__note">
        {/* A form still empty says how to fill it, not what is missing. */}
        {problem && (label.trim() !== '' || preset) ? problem : (preset?.note ?? preset?.reminder ?? 'Leave the amount empty for a note such as Disadvantage. Your own aura is already counted.')}
      </p>
      <div className="buff-form__actions">
        <button type="submit" className="btn" disabled={problem !== null}>
          Add effect
        </button>
        <button type="button" className="btn btn--quiet" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  )
}
