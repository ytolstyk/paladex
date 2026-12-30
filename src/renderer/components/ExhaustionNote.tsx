import { exhaustionEffect } from '@/domain/exhaustion'
import { selectExhaustion } from '@/state/selectors'
import { usePlayStore } from '@/state/session'

/** Says why the d20 numbers below are lower than usual. Nothing when not exhausted. */
export function ExhaustionNote(): React.JSX.Element | null {
  const level = usePlayStore(selectExhaustion)
  if (level === 0) return null
  return (
    <p className="attack-strip">
      <strong>Exhaustion {level}:</strong> {exhaustionEffect(level)}. Attack, check and save numbers here include it; save DCs are not affected.
    </p>
  )
}
