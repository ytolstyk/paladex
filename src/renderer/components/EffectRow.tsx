import type { ScoreEffect } from '@shared/constants'
import { effectText } from '@/domain/scoreText'

/** One temporary effect on a score, with what ends it and the button that does. */
export function EffectRow({ effect, onEnd }: { effect: ScoreEffect; onEnd(id: string): void }): React.JSX.Element {
  const text = effectText(effect)
  return (
    <li className="effect" data-kind={effect.kind}>
      <span className="effect__text">
        <strong>{text}</strong>
        {effect.until && <span className="muted">Until {effect.until}</span>}
      </span>
      <button type="button" className="btn btn--action" aria-label={`End ${text}`} onClick={() => onEnd(effect.id)}>
        End
      </button>
    </li>
  )
}
