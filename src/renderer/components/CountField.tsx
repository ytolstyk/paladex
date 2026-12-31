interface CountFieldProps {
  value: number
  min: number
  max: number
  /** The accessible name. */
  label: string
  /** Called with a typed whole number that differs from `value`. The caller's action has the last word on the range. */
  onCommit(typed: number): void
  /** False when a half-typed number must not land: only Enter commits, and leaving the field puts the old one back. */
  commitOnBlur?: boolean
}

/**
 * A number you can type over: Enter or (unless `commitOnBlur` is off) leaving the field commits it, Escape or junk puts it back. Uncontrolled and keyed by
 * `value`, so a change from anywhere else (a button, Undo, a rest) shows at once.
 */
export function CountField({ value, min, max, label, onCommit, commitOnBlur = true }: CountFieldProps): React.JSX.Element {
  const commit = (field: HTMLInputElement): void => {
    const typed = Number.parseInt(field.value, 10)
    field.value = String(value) // a change, if any, remounts the field; this covers "nothing changed"
    if (Number.isSafeInteger(typed) && typed !== value) onCommit(typed)
  }
  return (
    <input
      key={value}
      className="count-field"
      type="number"
      min={min}
      max={max}
      inputMode="numeric"
      defaultValue={value}
      aria-label={label}
      onFocus={(e) => e.currentTarget.select()}
      onWheel={(e) => e.currentTarget.blur()} // a scroll over the field must not step the number
      onBlur={(e) => {
        if (commitOnBlur) commit(e.currentTarget)
        else e.currentTarget.value = String(value)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          if (!commitOnBlur) commit(e.currentTarget)
          e.currentTarget.blur()
        }
        else if (e.key === 'Escape') {
          e.stopPropagation() // cancel the typing only, not a popover or the settings page behind it
          e.currentTarget.value = String(value)
          e.currentTarget.blur()
        }
      }}
    />
  )
}
