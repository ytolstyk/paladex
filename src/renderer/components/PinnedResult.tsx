import { useUiStore } from '@/state/uiStore'

/** A card the search went to that the filters are hiding: shown on top, with the filters left as they were. */
export function PinnedResult({ cardsClass = '', children }: { cardsClass?: string; children: React.ReactNode }): React.JSX.Element {
  const dismiss = useUiStore((s) => s.dismissReveal)
  return (
    <section className="spell-level pinned-result" aria-label="Found by search">
      <h2 className="spell-level__title">Found by search</h2>
      <p className="muted pinned-result__why">
        Not in the list your filters show.{' '}
        <button type="button" className="btn btn--action" onClick={dismiss}>
          Dismiss
        </button>
      </p>
      <div className={`spell-level__cards ${cardsClass}`}>{children}</div>
    </section>
  )
}
