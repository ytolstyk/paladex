import { useState } from 'react'
import { TARGET_MAX } from '@shared/constants'
import { cleanTarget } from '@/domain/targets'

interface NameFieldProps {
  /** The name as saved; '' for none. */
  name: string
  /** The button's words. */
  text: string
  title: string
  /** The field's accessible name. */
  label: string
  /** Called with what was typed, only when it differs from `name`. */
  onSave(typed: string): void
}

/**
 * An optional name, editable in place: a small button that becomes a field. Enter or leaving the field saves (an emptied field
 * clears the name), Escape puts it back.
 */
export function NameField({ name, text, title, label, onSave }: NameFieldProps): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)

  if (draft === null) {
    return (
      <button type="button" className="target-field" title={title} onClick={() => setDraft(name)}>
        {text}
      </button>
    )
  }
  const save = (): void => {
    if (cleanTarget(draft) !== name) onSave(draft)
    setDraft(null)
  }
  return (
    <input
      className="field target-field__input"
      type="text"
      autoFocus
      autoComplete="off"
      maxLength={TARGET_MAX}
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') save()
        else if (e.key === 'Escape') {
          e.stopPropagation()
          setDraft(null)
        }
      }}
    />
  )
}
