import { overrideTexts } from '@/domain/scoreText'
import { selectScoreChanges } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'
import { EffectRow } from './EffectRow'

/**
 * What is changing the ability scores, so a curse is in view from any tab. Drawn only when something is: effects can be ended
 * here, and a switched-off item or a typed base score is listed (they are changed on the Stats tab).
 */
export function ScoreEffectsPanel(): React.JSX.Element | null {
  const changes = usePlayStore(selectScoreChanges)
  const end = usePlayStore((s) => s.endScoreEffect)
  const overrides = overrideTexts(catalog.character, changes)
  if (changes.effects.length === 0 && overrides.length === 0) return null

  return (
    <section className="panel score-effects" aria-label="Ability score effects">
      <h2 className="panel__title">Ability effects</h2>
      <ul className="effect-list">
        {changes.effects.map((effect) => (
          <EffectRow key={effect.id} effect={effect} onEnd={end} />
        ))}
        {overrides.map((text) => (
          <li key={text} className="effect">
            <span className="effect__text muted">{text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
