import { findKey } from '@/domain/findKeys'
import { selectHeroicInspiration } from '@/state/selectors'
import { usePlayStore } from '@/state/session'
import { HeroicIcon } from './Ornaments'

/**
 * Heroic Inspiration (2024 rules): one point of luck the table gives, spent to reroll a die just rolled. It lives in the banner so it is never
 * out of sight: a dim engraved star when there is none, a lit gilt one when it is held. A tap gains or spends it (the toast says what spending
 * means, and Undo takes it back). A rest leaves it alone; it is held until used.
 */
export function HeroicInspiration(): React.JSX.Element {
  const held = usePlayStore(selectHeroicInspiration)
  const setHeld = usePlayStore((s) => s.setHeroicInspiration)
  return (
    <button
      type="button"
      className="heroic"
      data-find={findKey.vital('heroic')}
      data-held={held || undefined}
      aria-pressed={held}
      aria-label="Heroic Inspiration"
      title={held ? 'Heroic Inspiration held: tap to spend it and reroll a die you just rolled' : 'No Heroic Inspiration: tap to gain it'}
      onClick={() => setHeld(!held)}
    >
      <HeroicIcon className="heroic__icon" held={held} />
      <span className="heroic__label">Heroic</span>
    </button>
  )
}
