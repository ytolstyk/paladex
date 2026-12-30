import { useEffect, useMemo, useRef, useState } from 'react'
import { buildFindIndex, searchFinder, type FindEntry } from '@/domain/finder'
import { plural } from '@/domain/describe'
import { useModifiers } from '@/hooks/useModifiers'
import { useScoredCharacter } from '@/hooks/useScoredCharacter'
import { catalog, usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'

const LIST_ID = 'finder-results'
const optionId = (index: number): string => `finder-option-${index}`

/** The "find anything" box (Cmd/Ctrl+K). Mounted only while open, so it costs nothing otherwise. */
export function Finder(): React.JSX.Element | null {
  const open = useUiStore((s) => s.finderOpen)
  return open ? <FinderDialog /> : null
}

/**
 * A native modal dialog with a combobox. Its keys and presses stop here: the drawer, the settings page and the chart behind
 * listen on the document and must not act on an Esc or a click meant for this box.
 */
function FinderDialog(): React.JSX.Element {
  const close = useUiStore((s) => s.closeFinder)
  const goTo = useUiStore((s) => s.goTo)
  const play = usePlayStore((s) => s.play)
  const character = useScoredCharacter()
  const mods = useModifiers()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)

  const index = useMemo(() => (play ? buildFindIndex({ catalog, character, mods, play }) : []), [character, mods, play])
  const groups = useMemo(() => searchFinder(catalog, index, query), [index, query])
  const flat = useMemo(() => groups.flatMap((g) => g.entries), [groups])
  const current = Math.min(active, flat.length - 1)

  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => el?.close()
  }, [])

  useEffect(() => {
    document.getElementById(optionId(current))?.scrollIntoView({ block: 'nearest' })
  }, [current, query])

  const dismiss = (): void => {
    dialog.current?.close() // hands focus back to where it was
    close()
  }
  const choose = (found: FindEntry): void => {
    // Closed first, so the focus it hands back cannot take over from the target's.
    dialog.current?.close()
    goTo(found.target)
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    e.stopPropagation()
    const toggled = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'
    if (e.key === 'Escape' || toggled) {
      e.preventDefault()
      dismiss()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (flat.length > 0) setActive((current + (e.key === 'ArrowDown' ? 1 : flat.length - 1)) % flat.length)
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      const found = flat[current]
      if (found) choose(found)
    }
  }

  let position = 0
  return (
    <dialog
      ref={dialog}
      className="finder"
      aria-label="Find anything"
      onKeyDown={onKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
      // A fallback for a close we did not ask for; ignored if the dialog was shown again (React's double mount in development).
      onClose={() => !dialog.current?.open && close()}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      // A press on the dialog element itself is a press on the darkened page around the box.
      onClick={(e) => e.target === e.currentTarget && dismiss()}
    >
      <div className="finder__box">
        <input
          className="field finder__input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={LIST_ID}
          aria-activedescendant={flat.length > 0 ? optionId(current) : undefined}
          aria-label="Find anything on the sheet"
          placeholder="Try “wisdom save”, “saving throws” or a spell…"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
        />
        <p className="sr-only" role="status">
          {plural(flat.length, 'result', 'results')}
        </p>
        <div className="finder__results" id={LIST_ID} role="listbox" aria-label="Results">
          {groups.map((group) => (
            <div key={group.id} role="group" aria-label={group.title}>
              <p className="finder__group" aria-hidden="true">
                {group.title}
              </p>
              {group.entries.map((found) => {
                const at = position++
                return (
                  <div
                    key={found.id}
                    id={optionId(at)}
                    className="finder__option"
                    role="option"
                    aria-selected={at === current}
                    onMouseMove={() => setActive(at)}
                    onClick={() => choose(found)}
                  >
                    <span className="finder__text">
                      <span className="finder__title">{found.title}</span>
                      <span className="finder__context">{[found.context, found.note].filter(Boolean).join(' · ')}</span>
                    </span>
                    {found.value !== undefined && <span className="finder__value">{found.value}</span>}
                  </div>
                )
              })}
              {group.more > 0 && <p className="finder__more muted">+{group.more} more</p>}
            </div>
          ))}
          {flat.length === 0 && <p className="finder__more muted">Nothing on the sheet matches.</p>}
        </div>
        <p className="finder__help muted">↑ ↓ to choose · Enter to go there · Esc to close</p>
      </div>
    </dialog>
  )
}
