import { useState } from 'react'
import { TARGET_MAX } from '@shared/constants'
import { cleanTarget } from '@/domain/targets'
import { usePlayStore } from '@/state/session'

/**
 * The name on one casting, editable in place (a timer row, a history line): a small "who?" that becomes a field. Enter or leaving
 * the field saves (an emptied field clears the name), Escape puts it back. Give it a key per casting, so a recast starts afresh.
 */
export function TargetField({ spellId, at, target }: { spellId: string; at: number | null; target: string }): React.JSX.Element {
  const setTarget = usePlayStore((s) => s.setTarget)
  const [draft, setDraft] = useState<string | null>(null)

  if (draft === null) {
    return (
      <button type="button" className="target-field" title={target ? `On ${target}: press to change` : 'Say who got it'} onClick={() => setDraft(target)}>
        {target ? `on ${target}` : 'who?'}
      </button>
    )
  }
  const save = (): void => {
    if (cleanTarget(draft) !== target) setTarget(spellId, at, draft)
    setDraft(null)
  }
  return (
    <input
      className="field target-field__input"
      type="text"
      autoFocus
      autoComplete="off"
      maxLength={TARGET_MAX}
      aria-label="Who got it"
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
