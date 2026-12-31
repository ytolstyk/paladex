import { fillDice, parseDie } from '@/domain/diceEntry'

interface DiceFieldsProps {
  label: string
  count: number
  sides: number
  /** As typed; shorter than `count` means the rest are empty. */
  texts: readonly string[]
  onChange(texts: string[]): void
}

/** One field per die, for a roll made at the table or here. "Roll" fills the empty ones only. */
export function DiceFields({ label, count, sides, texts, onChange }: DiceFieldsProps): React.JSX.Element {
  const shown = Array.from({ length: count }, (_, i) => texts[i] ?? '')
  const set = (index: number, text: string): void => onChange(shown.map((old, i) => (i === index ? text : old)))
  const wrong = shown.some((text) => text.trim() !== '' && parseDie(text, sides) === null)

  return (
    <div className="dice-fields" role="group" aria-label={`${label}: ${count}d${sides}`}>
      {shown.map((text, i) => (
        <input
          key={i}
          className="field dice-fields__die"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          placeholder={`d${sides}`}
          aria-label={`${label}, die ${i + 1} of ${count} (d${sides})`}
          aria-invalid={(text.trim() !== '' && parseDie(text, sides) === null) || undefined}
          value={text}
          onChange={(e) => set(i, e.target.value)}
        />
      ))}
      <button type="button" className="btn" disabled={shown.every((t) => t.trim() !== '')} onClick={() => onChange(fillDice(shown, count, sides))}>
        Roll
      </button>
      <button type="button" className="btn btn--quiet" disabled={shown.every((t) => t === '')} onClick={() => onChange([])}>
        Clear
      </button>
      {wrong && <span className="dice-fields__error">1 to {sides}</span>}
    </div>
  )
}
