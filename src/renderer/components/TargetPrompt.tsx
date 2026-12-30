import { useEffect, useState } from 'react'
import { TARGET_MAX } from '@shared/constants'
import { cleanTarget, knownNames, splitNames, targetOf, toggleName } from '@/domain/targets'
import { saveNameDraft } from '@/state/namePrompt'
import { catalog, usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'

/** How long an untouched prompt stays. One with focus or unsaved text stays until it is dealt with. */
const PROMPT_MS = 20_000
const CHIP_COUNT = 6

/**
 * "Who got Bless?", offered after a cast. Optional: it takes no focus and blocks nothing, and ignoring it costs nothing. Enter or a
 * name chip saves; only Escape and × throw typed text away (the next cast saves it, see `saveNameDraft`).
 */
export function TargetPrompt(): React.JSX.Element | null {
  const prompt = useUiStore((s) => s.namePrompt)
  return prompt ? <Prompt key={`${prompt.spellId}:${prompt.at}`} spellId={prompt.spellId} at={prompt.at} /> : null
}

function Prompt({ spellId, at }: { spellId: string; at: number }): React.JSX.Element | null {
  const draft = useUiStore((s) => s.namePrompt?.draft ?? null)
  const setDraft = useUiStore((s) => s.setNameDraft)
  const close = useUiStore((s) => s.closeNamePrompt)
  const saved = usePlayStore((s) => (s.play ? targetOf(s.play, spellId, at) : null))
  const setTarget = usePlayStore((s) => s.setTarget)
  // Read once, as the prompt opens: chips that re-sorted on a tap would jump from under the pointer (and drop keyboard focus).
  const [chips] = useState(() => {
    const play = usePlayStore.getState().play
    return play ? knownNames(play, CHIP_COUNT) : []
  })
  const [focused, setFocused] = useState(false)
  const gone = saved === null
  const shown = draft ?? saved ?? ''
  // An emptied but unsaved field is a change too: closing on it would quietly keep the old name.
  const idle = !focused && (draft === null || cleanTarget(draft) === (saved ?? ''))

  // The casting was undone, or has left the sheet: nothing to name.
  useEffect(() => {
    if (gone) close()
  }, [gone, close])
  // `saved` is a dependency so that a chip tap, which saves, starts the countdown again.
  useEffect(() => {
    if (!idle) return
    const timer = window.setTimeout(close, PROMPT_MS)
    return () => window.clearTimeout(timer)
  }, [idle, saved, close])
  if (gone) return null

  const name = catalog.nameOf(spellId)
  const inUse = new Set(splitNames(shown).map((n) => n.toLowerCase()))
  const tap = (chip: string): void => {
    setTarget(spellId, at, toggleName(shown, chip))
    setDraft(null)
  }

  return (
    <form
      className="target-prompt"
      aria-label={`Who got ${name}?`}
      onSubmit={(e) => {
        e.preventDefault()
        saveNameDraft()
        close()
      }}
      // Escape here closes only the prompt, not the drawer or list behind it.
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        close()
      }}
      onFocus={() => setFocused(true)}
      onBlur={(e) => setFocused(e.currentTarget.contains(e.relatedTarget))}
    >
      <div className="target-prompt__row">
        <label className="target-prompt__label" htmlFor="target-prompt-input">
          Who got {name}?
        </label>
        <input
          id="target-prompt-input"
          className="field target-prompt__input"
          type="text"
          autoComplete="off"
          maxLength={TARGET_MAX}
          placeholder="Optional"
          value={shown}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn btn--action" disabled={!cleanTarget(shown) && !saved}>
          Save
        </button>
        <button type="button" className="btn btn--quiet" aria-label="Dismiss" onClick={close}>
          ×
        </button>
      </div>
      {chips.length > 0 && (
        <div className="chips target-prompt__chips" role="group" aria-label="Names used before">
          {chips.map((chip) => (
            <button key={chip} type="button" className="chip" aria-pressed={inUse.has(chip.toLowerCase())} onClick={() => tap(chip)}>
              {chip}
            </button>
          ))}
        </div>
      )}
    </form>
  )
}
