import { useEffect, useRef } from 'react'

/**
 * A native modal dialog for something the player fills in: it holds focus and hands it back to what opened it. Only Esc and its own
 * buttons close it (a stray press on the backdrop must not throw away typed dice). The sheet's shortcuts are off while one is open
 * (`isModalOpen`), and the toast behind it is inert, so anything the player must see belongs inside.
 */
export function Modal({ title, onClose, children }: { title: string; onClose(): void; children: React.ReactNode }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => el?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="sheet-dialog panel"
      aria-label={title}
      // Esc still reaches the dialog (see `onCancel`); the drawer and the settings page behind must not act on it too.
      onKeyDown={(e) => e.key === 'Escape' && e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Ignored if the dialog has been shown again since the close (React's double mount in development).
      onClose={() => !dialog.current?.open && onClose()}
    >
      <header className="sheet-dialog__head">
        <h2 className="panel__title">{title}</h2>
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          Close
        </button>
      </header>
      {children}
    </dialog>
  )
}
