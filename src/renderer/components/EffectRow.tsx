interface EffectRowProps {
  title: string
  detail: string
  /** A score effect's kind, which colors the rule beside it. */
  kind?: string
  onEnd(): void
}

/** One thing on the character, with what ends it and the button that does. */
export function EffectRow({ title, detail, kind, onEnd }: EffectRowProps): React.JSX.Element {
  return (
    <li className="effect" data-kind={kind}>
      <span className="effect__text">
        <strong>{title}</strong>
        {detail && <span className="muted">{detail}</span>}
      </span>
      <button type="button" className="btn btn--action" aria-label={`End ${title}`} onClick={onEnd}>
        End
      </button>
    </li>
  )
}
