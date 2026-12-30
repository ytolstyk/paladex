import { exhaustionEffect } from '@/domain/exhaustion'
import { selectExhaustion } from '@/state/selectors'
import { usePlayStore } from '@/state/session'

/** Said above numbers that do not include the penalty, so a base number is not rolled with by mistake. Nothing when not exhausted. */
export function ExhaustionNote(): React.JSX.Element | null {
  const level = usePlayStore(selectExhaustion)
  if (level === 0) return null
  return (
    <p className="attack-strip">
      <strong>Exhaustion {level}:</strong> {exhaustionEffect(level)}. Attack, check and save bonuses here do not include it; save DCs are not affected.
    </p>
  )
}
