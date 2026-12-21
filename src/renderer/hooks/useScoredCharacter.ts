import type { ScoredCharacter } from '@shared/types'
import { scoredCharacter } from '@/domain/scores'
import { selectScoreChanges } from '@/state/selectors'
import { catalog, usePlayStore } from '@/state/session'

/** The character with the scores that count right now. Every number derived from a score is read through this. */
export function useScoredCharacter(): ScoredCharacter {
  return scoredCharacter(catalog.character, usePlayStore(selectScoreChanges))
}
