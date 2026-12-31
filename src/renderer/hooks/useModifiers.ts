import { useMemo } from 'react'
import { modifiersOf, type ModifierPlay, type Modifiers } from '@/domain/modifiers'
import { selectBuffs, selectConditions, selectExhaustion, selectHp, selectOverrides } from '@/state/selectors'
import { usePlayStore } from '@/state/session'
import { useScoredCharacter } from './useScoredCharacter'

/** What moves the shown numbers away from the sheet's right now (`domain/modifiers.ts`). The same object until one of its sources changes. */
export function useModifiers(): Modifiers {
  const character = useScoredCharacter()
  const buffs = usePlayStore(selectBuffs)
  const conditions = usePlayStore(selectConditions)
  const overrides = usePlayStore(selectOverrides)
  const exhaustion = usePlayStore(selectExhaustion)
  // Only whether the character is up matters (the aura), so a hit point ticking by does not rebuild the numbers.
  const up = usePlayStore((s) => (selectHp(s) ?? 1) > 0)
  return useMemo(() => {
    const play: ModifierPlay = { buffs, conditions, exhaustion, overrides, vitals: { hp: up ? 1 : 0 } }
    return modifiersOf(character, play)
  }, [character, buffs, conditions, exhaustion, overrides, up])
}
