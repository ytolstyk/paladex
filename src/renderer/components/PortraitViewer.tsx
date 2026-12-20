import { useEffect, useRef } from 'react'
import { neighborPainting, paintingOf, shownFace, type PaintingId } from '@/domain/portraits'
import { usePortraitStore } from '@/state/portraitStore'
import { selectInitiative } from '@/state/selectors'
import { usePlayStore } from '@/state/session'
import { useUiStore } from '@/state/uiStore'
import { PAINTING_FILES, type PaintingFiles } from './paintings'

/** Opens the viewer on whatever the medallion shows right now (the helmed twin during a fight). */
export function openShownPainting(): void {
  const { painting, helm } = usePortraitStore.getState()
  const initiative = selectInitiative(usePlayStore.getState())
  useUiStore.getState().openViewer(shownFace({ painting, helm }, initiative))
}

/** A painting at full size over the sheet, with the rest of the gallery a press or an arrow key away. */
export function PortraitViewer(): React.JSX.Element | null {
  const id = useUiStore((s) => s.viewer)
  return id !== null && PAINTING_FILES ? <Viewer id={id} files={PAINTING_FILES} /> : null
}

/**
 * A native modal dialog: it holds focus and hands focus back to what opened it. Every way out, Esc included, goes through
 * `close`, which clears the store itself: the dialog's own `close` event waits for a painted frame, so it can arrive late in a
 * covered window and is only a fallback. While it is open the sheet's shortcuts are off (`useShortcuts`).
 */
function Viewer({ id, files }: { id: PaintingId; files: Record<PaintingId, PaintingFiles> }): React.JSX.Element {
  const openViewer = useUiStore((s) => s.openViewer)
  const closeViewer = useUiStore((s) => s.closeViewer)
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const { title } = paintingOf(id)

  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    closeButton.current?.focus() // the dialog would pick the first button, which is "previous"
    return () => el?.close()
  }, [])

  const close = (): void => {
    dialog.current?.close()
    closeViewer()
  }
  const step = (by: 1 | -1): void => openViewer(neighborPainting(id, by))

  const onKeyDown = (e: React.KeyboardEvent): void => {
    // Esc still reaches the dialog (see `onCancel`); the drawer and the settings page behind must not act on it too.
    if (e.key === 'Escape') e.stopPropagation()
    else if (e.repeat) return // a held arrow would outrun the pictures being decoded
    else if (e.key === 'ArrowLeft') step(-1)
    else if (e.key === 'ArrowRight') step(1)
  }

  return (
    <dialog
      ref={dialog}
      className="viewer"
      aria-label={`Painting: ${title}`}
      onKeyDown={onKeyDown}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      // Ignored if the dialog has been shown again since the close (React's double mount in development).
      onClose={() => !dialog.current?.open && closeViewer()}
      // A press on the dialog element itself is a press on the darkened page around the picture.
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <figure className="viewer__frame">
        <img className="viewer__image" src={files[id].full} alt={title} draggable={false} />
        <figcaption className="viewer__bar">
          <button type="button" className="btn" onClick={() => step(-1)} aria-label="Previous painting">
            ‹
          </button>
          <span className="viewer__title" aria-live="polite">
            {title}
          </span>
          <button type="button" className="btn" onClick={() => step(1)} aria-label="Next painting">
            ›
          </button>
          <button ref={closeButton} type="button" className="btn" onClick={close}>
            Close
          </button>
        </figcaption>
      </figure>
    </dialog>
  )
}
